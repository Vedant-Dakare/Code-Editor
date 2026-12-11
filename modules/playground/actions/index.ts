"use server"

import { isProjectTree } from "../lib/validate-tree"
import { db } from "@/lib/db"
import { TemplateFolder } from "../lib/path-to-json"
import { currentUser } from "@/modules/auth/actions"

export const getPlaygroundById = async(id: string) => {
    const user = await currentUser();
    if (!user?.id) throw new Error("Sign in required");
    try {
        const playground = await db.playground.findUnique({
            where:{id, userId: user.id},
            select:{
                title: true,
                updatedAt: true,
                templateFile: {
                    select: {
                        content: true
                    }
                }
            }
        })
        return playground
    } catch (error) {
        console.log(error);
    }
}

export const SaveUpdatedCode = async(playgroundId: string,data: TemplateFolder, expectedRevision?: string) => {
    const user = await currentUser();
    if (!user?.id) throw new Error("Sign in required");
    const content = JSON.stringify(data);
    if (!isProjectTree(data) || Buffer.byteLength(content) > 4_000_000) throw new Error("Invalid project tree");
    const project = await db.playground.update({
      where: { id: playgroundId, userId: user.id, ...(expectedRevision && { updatedAt: new Date(expectedRevision) }) },
      data: { updatedAt: new Date(Math.max(Date.now(), expectedRevision ? Date.parse(expectedRevision) + 1 : 0)), templateFile: { upsert: { update: { content }, create: { content } } } },
      select: { updatedAt: true, templateFile: true },
    });
    return { ...project.templateFile, revision: project.updatedAt.toISOString() };
}
