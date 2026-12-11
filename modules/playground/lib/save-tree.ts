import type {TemplateFolder} from "./path-to-json"

export function mergeFileEdits(source: TemplateFolder, files: {id: string, content: string}[]) {
    const tree = structuredClone(source)
    const changes = new Map(files.map(f => [f.id, f.content]))
    function update(folder: TemplateFolder, parent = "") {
      for (const item of folder.items) {
        if ("folderName" in item) update(item, parent + item.folderName + "/")
        else {
          const path = parent + [item.filename, item.fileExtension].filter(Boolean).join(".")
          const value = changes.get(path)
          if (value !== undefined) { item.content = value; changes.delete(path) }
        }
      }
    }
    update(tree)
    if (changes.size) throw new Error("A file moved. Reopen it before saving.")
    return tree
}
