import { readTemplateStructureFromJson, saveTemplateStructureToJson } from "@/modules/playground/lib/path-to-json";
import { db } from "@/lib/db";
import path from "path";
import fs from "fs/promises";
import { NextRequest } from "next/server";
import { templatePaths } from "@/lib/template";

function validateJsonStructure(data: unknown): boolean {
    try {
        JSON.parse(JSON.stringify(data))
        return true;
    } catch (error) {
        console.error("Invalid JSON structure:", error);
        return false;
    }
}

export async function GET(request: NextRequest, {params} : {params: Promise<{id:String}>}) {
    const {id} = await params;

    if(!id) {
        return Response.json({error: "Missing playground Id"}, {status: 400});
    }

    const playground = await db.playground.findUnique({
        where:{id: String(id)},
    })
 
    if(!playground) {
        return Response.json({error: "Playground not found"}, {status: 404});
    } 

    const templateKeys = playground.template as keyof typeof templatePaths;
    const templatePath = templatePaths[templateKeys];
   
    if(!templatePath) {
        return Response.json({error: "Template path not found"}, {status: 404});
    }

    try {
        const inputPath = path.join(process.cwd(),templatePath)
        // Unique temp file per request: concurrent loads of the same
        // template previously raced on a single shared filename (one request
        // could delete the file while another was still reading it).
        const outputFile = path.join(process.cwd(),`output/${templateKeys}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`)

        await saveTemplateStructureToJson(inputPath, outputFile);
        const result = await readTemplateStructureFromJson(outputFile);

        if(!validateJsonStructure(result)) {
            return Response.json({error: "Invalid JSON structure"}, {status: 500});
        }

        await fs.unlink(outputFile);
        
        return Response.json({success: true ,templateJson: result}, {status: 200});
    } catch (error) {
        console.error("Error reading template structure:", error);
        return Response.json({error: "Error reading template structure"}, {status: 500});
    }

}
