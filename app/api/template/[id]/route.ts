import { scanTemplateDirectory } from "@/modules/playground/lib/path-to-json"
import { currentUser } from "@/modules/auth/actions"
import { db } from "@/lib/db"
import { templatePaths } from "@/lib/template"
import path from "node:path"

export async function GET(_request: Request, { params }: { params: Promise<{id: string}> }) {
  const user = await currentUser()
  if (!user?.id) return Response.json({ error: "Sign in required" }, { status: 401 })
  const { id } = await params
  const project = await db.playground.findUnique({ where: { id, userId: user.id }, select: { template: true } })
  if (!project) return Response.json({ error: "Project unavailable" }, { status: 404 })
  const templateJson = await scanTemplateDirectory(path.join(process.cwd(), "code-editor-starter", path.basename(templatePaths[project.template])))
  return Response.json({ success: true, templateJson })
}
