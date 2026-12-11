import { configuredModel, inferenceError, requestOllama } from "@/lib/ollama";
import { readJsonObject, RequestBodyError } from "@/lib/request-json";
import { allowInference } from "@/lib/ai-budget";
import { currentUser } from "@/modules/auth/actions";
import { type NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CodeSuggestionRequest {
  fileContent: string;
  cursorLine: number;
  cursorColumn: number;
  suggestionType: string;
  fileName?: string;
  languageId?: string;
}

interface CodeContext {
  language: string;
  framework: string;
  beforeContext: string;
  currentLine: string;
  afterContext: string;
  cursorPosition: { line: number; column: number };
  isInFunction: boolean;
  isInClass: boolean;
  isAfterComment: boolean;
  incompletePatterns: string[];
}

export async function POST(request: NextRequest) {
  const userId = (await currentUser())?.id;
  if (!userId) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!allowInference(userId)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  try {
    const body = await readJsonObject(request, 512_000) as CodeSuggestionRequest;

    const { fileContent, cursorLine, cursorColumn, suggestionType, fileName, languageId } = body;

    if (typeof fileContent !== "string" || fileContent.length > 400000 || !Number.isInteger(cursorLine) || !Number.isInteger(cursorColumn) || cursorLine < 0 || cursorColumn < 0 || typeof suggestionType !== "string" || suggestionType.length > 60) {
      return NextResponse.json(
        { error: "Invalid input parameters" },
        { status: 400 }
      );
    }

    const line = fileContent.split("\n")[cursorLine];
    if (line === undefined || cursorColumn > line.length || (fileName != null && typeof fileName !== "string") ||
        (languageId != null && typeof languageId !== "string")) {
      return NextResponse.json({error: "Invalid cursor or language"}, {status: 400});
    }
    const context = analyzeCodeContext(
      fileContent,
      cursorLine,
      cursorColumn,
      fileName,
      languageId
    );

    let suggestion = await generateSuggestion(context, request.signal);

    const fence = suggestion.match(/^\s*\x60{3}[^\n]*\n([\s\S]*?)\n?\x60{3}\s*$/);
    if (fence) suggestion = fence[1];
    const prefix = context.currentLine.slice(0, cursorColumn);
    // Small instruction models sometimes echo the surrounding function in their reply.
    const lines = suggestion.split("\n");
    const echoed = prefix.trim() ? lines.findIndex(line => line.trimStart().startsWith(prefix.trimStart())) : -1;
    if (echoed >= 0) {
      suggestion = lines[echoed].trimStart().slice(prefix.trimStart().length);
    }
    const suffix = context.currentLine.slice(cursorColumn);
    if (suffix && suggestion.endsWith(suffix)) suggestion = suggestion.slice(0, -suffix.length);

    return NextResponse.json({
      suggestion,
      context,
      metadata: {
        language: context.language,
        framework: context.framework,
        position: context.cursorPosition,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof RequestBodyError) return NextResponse.json({error: error.message}, {status: error.status});
    const failure = inferenceError(error);
    return NextResponse.json({error: failure.message}, {status: failure.status});
  }
}

function analyzeCodeContext(
  content: string,
  line: number,
  column: number,
  fileName?: string,
  languageId?: string
): CodeContext {
  const lines = content.split("\n");
  const currentLine = lines[line] || "";

  const contextRadius = 10;
  const startLine = Math.max(0, line - contextRadius);
  const endLine = Math.min(lines.length, line + contextRadius);

  const beforeContext = lines.slice(startLine, line).join("\n");
  const afterContext = lines.slice(line + 1, endLine).join("\n");

  const language = detectLanguage(content, fileName, languageId);
  const framework = detectFramework(content);

  const isInFunction = detectInFunction(lines, line);
  const isInClass = detectInClass(lines, line);
  const isAfterComment = detectAfterComment(currentLine, column);
  const incompletePatterns = detectIncompletePatterns(currentLine, column);

  return {
    language,
    framework,
    beforeContext,
    currentLine,
    afterContext,
    cursorPosition: { line, column },
    isInFunction,
    isInClass,
    isAfterComment,
    incompletePatterns,
  };
}

async function generateSuggestion(context: CodeContext, signal: AbortSignal): Promise<string> {
  const column = context.cursorPosition.column;
  const before = [context.beforeContext, context.currentLine.slice(0, column)].join("\n").slice(-6000);
  const after = [context.currentLine.slice(column), context.afterContext].join("\n").slice(0, 2000);
  const response = await requestOllama("chat", {
    model: configuredModel(),
    messages: [{role: "user", content:
      "Complete this " + context.language + " line with only the missing expression." +
      (after.trim() ? "\nCode already following the cursor:\n" + after : "") +
      "\nCode up to the cursor:\n" + before}],
    stream: false, options: {temperature: 0, num_predict: 32},
  }, signal);
  const data = await response.json();
  return typeof data.message?.content === "string" ? data.message.content : "";
}

function detectLanguage(content: string, fileName?: string, languageId?: string): string {
  const idMap: Record<string, string> = {
    typescript: "TypeScript",
    javascript: "JavaScript",
    python: "Python",
    java: "Java",
    go: "Go",
  };

  if (languageId && idMap[languageId]) return idMap[languageId];

  if (fileName) {
    const ext = fileName.split(".").pop()?.toLowerCase();
    const extMap: Record<string, string> = {
      ts: "TypeScript",
      tsx: "TypeScript",
      js: "JavaScript",
      jsx: "JavaScript",
      py: "Python",
      java: "Java",
      go: "Go",
    };
    if (ext && extMap[ext]) return extMap[ext];
  }

  if (content.includes("interface ") || content.includes(": string")) return "TypeScript";
  if (content.includes("def ") || content.includes("import ")) return "Python";
  if (content.includes("func ") || content.includes("package ")) return "Go";

  return "JavaScript";
}

function detectFramework(content: string): string {
  if (content.includes("import React") || content.includes("useState")) return "React";
  if (content.includes("import Vue") || content.includes("<template>")) return "Vue";
  if (content.includes("@angular/") || content.includes("@Component")) return "Angular";
  if (content.includes("next/") || content.includes("getServerSideProps")) return "Next.js";
  return "None";
}

function detectInFunction(lines: string[], currentLine: number): boolean {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i];
    if (line?.match(/^\s*(function|def|const\s+\w+\s*=|let\s+\w+\s*=)/))
      return true;
    if (line?.match(/^\s*}/)) break;
  }
  return false;
}

function detectInClass(lines: string[], currentLine: number): boolean {
  for (let i = currentLine - 1; i >= 0; i--) {
    const line = lines[i];
    if (line?.match(/^\s*(class|interface)\s+/)) return true;
  }
  return false;
}

function detectAfterComment(line: string, column: number): boolean {
  const beforeCursor = line.substring(0, column);
  return /\/\/.*$/.test(beforeCursor) || /#.*$/.test(beforeCursor);
}

function detectIncompletePatterns(line: string, column: number): string[] {
  const beforeCursor = line.substring(0, column);
  const patterns: string[] = [];

  if (/^\s*(if|while|for)\s*\($/.test(beforeCursor.trim())) patterns.push("conditional");
  if (/^\s*(function|def)\s*$/.test(beforeCursor.trim())) patterns.push("function");
  if (/\{\s*$/.test(beforeCursor)) patterns.push("object");
  if (/\[\s*$/.test(beforeCursor)) patterns.push("array");
  if (/=\s*$/.test(beforeCursor)) patterns.push("assignment");
  if (/\.\s*$/.test(beforeCursor)) patterns.push("method-call");

  return patterns;
}