import type { TemplateFolder } from "./path-to-json"

export function isProjectTree(value: unknown): value is TemplateFolder {
  let count = 0
  const validName = (name: unknown): name is string =>
    typeof name === "string" && name.length > 0 && name.length <= 255 &&
    name !== "." && name !== ".." && !name.includes("/") && !name.includes("\\") && Array.from(name).every(c => c.charCodeAt(0) >= 32)

  function visit(node: unknown, depth: number): boolean {
    if (!node || typeof node !== "object" || ++count > 12000 || depth > 40) return false
    if ("folderName" in node) {
      if (!validName(node.folderName) || !("items" in node) || !Array.isArray(node.items)) return false
      const names = new Set<string>()
      for (const item of node.items) {
        if (!visit(item, depth + 1)) return false
        const name = item.folderName ?? [item.filename, item.fileExtension].filter(Boolean).join(".")
        if (names.has(name)) return false
        names.add(name)
      }
      return true
    }
    return depth > 0 && "filename" in node && validName(node.filename) &&
      "fileExtension" in node && (node.fileExtension === "" || validName(node.fileExtension)) &&
      "content" in node && typeof node.content === "string" &&
      (!("encoding" in node) || (node.encoding === "base64" && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(node.content)))
  }
  return visit(value, 0)
}
