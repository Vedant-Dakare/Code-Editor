import { useCallback, useEffect, useRef, useState } from "react"
import type { editor } from "monaco-editor"

export function useAISuggestions() {
  const [isEnabled, setEnabled] = useState(false)
  const [isLoading, setLoading] = useState(false)
  const [result, setResult] = useState<{suggestion: string, position: {line: number, column: number}} | null>(null)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const clear = useCallback(() => {
    pending.current?.abort()
    setResult(null)
    setLoading(false)
  }, [])
  const toggleEnabled = () => { clear(); setEnabled(value => !value) }
  async function fetchSuggestion(type: string, view: editor.IStandaloneCodeEditor) {
    const model = view.getModel()
    const cursor = view.getPosition()
    if (!isEnabled || !model || !cursor) return
    clear()
    const controller = new AbortController()
    pending.current = controller
    const revision = model.getVersionId()
    setLoading(true)
    try {
      const response = await fetch("/api/code-completion", {
        method: "POST", signal: controller.signal, headers: {"Content-Type":"application/json"},
        body: JSON.stringify({fileContent: model.getValue(), cursorLine: cursor.lineNumber - 1,
          cursorColumn: cursor.column - 1, suggestionType: type, languageId: model.getLanguageId(), fileName: model.uri.path}),
      })
      if (!response.ok) throw new Error("Completion unavailable")
      const {suggestion} = await response.json()
      if (!controller.signal.aborted && view.getModel() === model && revision === model.getVersionId() &&
        cursor.equals(view.getPosition() ?? {lineNumber: 0, column: 0}) && typeof suggestion === "string" && suggestion) {
        setResult({suggestion, position: {line: cursor.lineNumber, column: cursor.column}})
      }
    } catch (error) { if (!controller.signal.aborted) console.error("Completion unavailable", error) }
    finally { if (pending.current === controller) setLoading(false) }
  }
  return { isEnabled, isLoading, toggleEnabled, fetchSuggestion, suggestion: result?.suggestion ?? null,
    position: result?.position ?? null, clearSuggestion: clear }
}
