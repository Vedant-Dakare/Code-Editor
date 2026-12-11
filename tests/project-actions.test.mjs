import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import test from "node:test"
import ts from "typescript"

const require = createRequire(import.meta.url)
// Run the production action code against narrow Prisma and session doubles.
function loadActions(filename, user, db) {
  const source = readFileSync(new URL(filename, import.meta.url), "utf8")
  const {outputText} = ts.transpileModule(source, {compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }})
  const dependencies = {
    "@/lib/db": {db},
    "@/modules/auth/actions": {currentUser: async () => user},
    "../lib/validate-tree": {isProjectTree: () => true},
    "next/cache": {revalidatePath() {}},
    react: {cache: fn => fn},
  }
  const exports = {}
  Function("require", "exports", outputText)(id => dependencies[id] ?? require(id), exports)
  return exports
}
const dashboard = "../modules/dashboard/actions/index.ts"
const playground = "../modules/playground/actions/index.ts"

test("a missing session stops project listing before the database query", async () => {
  const actions = loadActions(dashboard, null, {})
  await assert.rejects(actions.getAllPlaygroundForUser(), /Sign in/)
})

test("metadata edits use owner scope and an explicit set of writable fields", async () => {
  let mutation
  const actions = loadActions(dashboard, {id: "owner"}, {playground: {async update(args) { mutation = args }}})
  await actions.editProjectById("project", {title: "  Notes  ", userId: "ignored"})
  assert.deepEqual(mutation.where, {id: "project", userId: "owner"})
  assert.deepEqual(mutation.data, {title: "Notes"})
})

test("saving requires the loaded project revision and returns the acknowledged revision", async () => {
  const old = new Date("2025-01-01")
  let current = old
  const rows = {async update({where, data}) {
    assert.equal(where.userId, "owner")
    if (where.updatedAt.getTime() !== current.getTime()) throw new Error("revision conflict")
    current = data.updatedAt
    return {updatedAt: current, templateFile: {content: data.templateFile.upsert.update.content}}
  }}
  const actions = loadActions(playground, {id: "owner"}, {playground: rows})
  const tree = {folderName: "root", items: []}
  const saved = await actions.SaveUpdatedCode("project", tree, old.toISOString())
  assert.deepEqual(JSON.parse(saved.content), tree)
  assert.equal(saved.revision, current.toISOString())
  await assert.rejects(actions.SaveUpdatedCode("project", tree, old.toISOString()), /conflict/)
})
