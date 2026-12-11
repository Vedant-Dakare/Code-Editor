import { useCallback, useEffect, useRef, useState } from "react"
import { isProjectTree } from "../lib/validate-tree"
import type { TemplateFolder } from "../lib/path-to-json"
import { getPlaygroundById, SaveUpdatedCode } from "../actions"

export function usePlayground(id: string) {
  const [playgroundData, setProject] = useState<{id: string, title: string} | null>(null)
  const [templateData, setTree] = useState<TemplateFolder | null>(null)
  const [error, setError] = useState<string | null>(null)
  const revision = useRef<string | null>(null)
  const saving = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const project = await getPlaygroundById(id)
        if (!project) throw new Error("This playground is unavailable.")
        const content = project.templateFile?.content
        let tree: unknown = typeof content === "string" ? JSON.parse(content) : content
        if (tree == null) {
          const response = await fetch("/api/template/" + id, { signal: controller.signal })
          if (!response.ok) throw new Error("The starter files could not be loaded.")
          tree = (await response.json()).templateJson
        }
        if (!isProjectTree(tree)) throw new Error("The saved file tree is invalid.")
        if (controller.signal.aborted) return
        revision.current = project.updatedAt.toISOString()
        setProject({id, title: project.title})
        setTree(tree)
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not open playground.")
      }
    }
    void load()
    return () => controller.abort()
  }, [id])

  const saveTemplateData = useCallback(async (tree: TemplateFolder) => {
    if (!revision.current || saving.current) throw new Error("Another save is pending.")
    saving.current = true
    try {
      const result = await SaveUpdatedCode(id, tree, revision.current)
      revision.current = result.revision
      setTree(tree)
    } finally { saving.current = false }
  }, [id])
  return { playgroundData, templateData, isLoading: !templateData && !error, error, saveTemplateData }
}
