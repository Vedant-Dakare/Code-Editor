import { configuredModel, inferenceError, requestOllama } from "@/lib/ollama";
import { readJsonObject, RequestBodyError } from "@/lib/request-json";
import { allowInference } from "@/lib/ai-budget";
import { currentUser } from "@/modules/auth/actions";


import { NextRequest, NextResponse } from "next/server";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequest {
  message: string;
  history: ChatMessage[];
  // Optional params sent by client
  model?: string;
  stream?: boolean;
  mode?: string;
}

function mapModelName(uiModel?: string): string {
  // Map UI model names to Ollama model tags
  switch (uiModel) {
    case "codellama":
      return "codellama:latest";
    case "llama2":
      return "llama2:latest";
    default:
      // Default to a lightweight model to fit lower RAM systems
      return configuredModel();
  }
}

export async function POST(req: NextRequest) {
  const userId = (await currentUser())?.id;
  if (!userId) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!allowInference(userId)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  try {
    const body = await readJsonObject(req, 512_000) as ChatRequest;
    const { message, history = [], model: uiModel } = body;

    // Validate input
    if (typeof message !== "string" || !message.trim() || message.length > 32000) {
      return NextResponse.json(
        { error: "Message is required and must be a string" },
        { status: 400 }
      );
    }

    // Validate history format
    const validHistory = Array.isArray(history)
      ? history.filter(
          (msg) =>
            msg &&
            typeof msg === "object" &&
            typeof msg.role === "string" &&
            typeof msg.content === "string" && msg.content.length <= 32000 &&
            ["user", "assistant"].includes(msg.role)
        )
      : [];

    const recentHistory = validHistory.slice(-10);

    const messages: ChatMessage[] = [
      ...recentHistory,
      { role: "user", content: message },
    ];

    // Resolve model name (fallback to a locally available model)
    const resolvedModel = mapModelName(uiModel);

    const stream = body.stream === true;
    const upstream = await requestOllama("chat", {
      model: resolvedModel,
      messages: [{role: "system", content: "You are a coding assistant. Give concise, practical answers and format code with Markdown."}, ...messages],
      stream,
      options: {temperature: 0.5, num_predict: 512},
    }, req.signal);

    if (stream) return new Response(upstream.body, {
      headers: {"Content-Type": "application/x-ndjson", "Cache-Control": "no-store"},
    });
    const data = await upstream.json();
    if (!data.message?.content) return NextResponse.json({error: "Ollama returned an empty reply."}, {status: 502});
    return NextResponse.json({response: data.message.content, model: resolvedModel, timestamp: new Date().toISOString()});
  } catch (error) {
    const failure = error instanceof RequestBodyError ? error : inferenceError(error);
    return NextResponse.json({error: failure.message}, {status: failure.status});
  }
}
