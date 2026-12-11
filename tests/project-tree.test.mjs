import test from "node:test"
import assert from "node:assert/strict"
import { isProjectTree } from "../modules/playground/lib/validate-tree.ts"

const file = { filename: "index", fileExtension: "ts", content: "export {}" }
const folder = (folderName, ...items) => ({ folderName, items })
test("allows same filename in separate folders", () => {
  assert.equal(isProjectTree(folder("root", folder("a", file), folder("b", file))), true)
})
test("rejects duplicate entries, separators and malformed content", () => {
  for (const invalid of [folder("root", file, file), folder("root", folder("../a")), folder("root", {...file, content: null})]) {
    assert.equal(isProjectTree(invalid), false)
  }
})

test("preserves binary assets and rejects invalid encodings", async () => {
  const { transformToWebContainerFormat } = await import("../modules/webcontainers/hooks/transformer.ts")
  const binary = {...file, content: "/wA=", encoding: "base64"}
  assert.ok(isProjectTree(folder("root", binary)))
  const mounted = transformToWebContainerFormat(folder("root", binary))
  assert.deepEqual([...mounted["index.ts"].file.contents], [255, 0])
  assert.equal(isProjectTree(folder("root", {...binary, content: "invalid!"})), false)
})

test("each selectable starter can be scanned, validated, and mounted", async () => {
  const { scanTemplateDirectory } = await import("../modules/playground/lib/path-to-json.ts")
  const { transformToWebContainerFormat } = await import("../modules/webcontainers/hooks/transformer.ts")
  const { templatePaths } = await import("../lib/template.ts")
  for (const path of Object.values(templatePaths)) {
    const tree = await scanTemplateDirectory("." + path)
    assert.ok(isProjectTree(tree), path)
    const mounted = transformToWebContainerFormat(tree)
    const pkg = JSON.parse(mounted["package.json"].file.contents)
    assert.ok(pkg.scripts.dev || pkg.scripts.start || pkg.scripts.serve, path)
    assert.ok(JSON.parse(mounted["package-lock.json"].file.contents).lockfileVersion)
  }
})

test("inference quotas expire and are scoped to the user", async () => {
  const {allowInference} = await import("../lib/ai-budget.ts")
  for (let i = 0; i < 20; i++) assert.ok(allowInference("one", 0))
  assert.equal(allowInference("one", 0), false)
  assert.ok(allowInference("two", 0))
  assert.ok(allowInference("one", 60000))
})

test("Save All merges edits by full path without mutating its starting snapshot", async () => {
  const {mergeFileEdits} = await import("../modules/playground/lib/save-tree.ts")
  const initial = folder("root", folder("a", file), folder("b", {...file}))
  const merged = mergeFileEdits(initial, [{id:"a/index.ts", content:"one"}, {id:"b/index.ts", content:""}])
  assert.deepEqual(merged.items.map(f => f.items[0].content), ["one", ""])
  assert.equal(initial.items[0].items[0].content, file.content)
  assert.throws(() => mergeFileEdits(initial, [{id:"missing.ts", content:"two"}]))
})
