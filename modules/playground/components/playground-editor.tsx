 "use client"

import Editor, {type Monaco} from "@monaco-editor/react"
import { useEffect, useRef } from "react"
import type { editor, languages, Position, CancellationToken } from "monaco-editor"
import { toast } from "sonner"
import type { TemplateFile } from "../lib/path-to-json"
import { configureMonaco, defaultEditorOptions, getEditorLanguage } from "../lib/editor-config"

interface Props {
  activeFile?: TemplateFile & {id: string}
  content: string
  onContentChange: (value: string) => void
  onSave: () => void
  onSaveAll: () => void
  suggestionsEnabled: boolean
  onLoadingChange: (loading: boolean) => void
}

export function PlaygroundEditor(props: Props) {
  const latest = useRef(props)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => { latest.current = props }, [props])
  useEffect(() => {
    if (!props.suggestionsEnabled) pending.current?.abort()
    return () => pending.current?.abort()
  }, [props.suggestionsEnabled])
  const language = getEditorLanguage(props.activeFile?.fileExtension ?? "")

  function registerSuggestions(view: editor.IStandaloneCodeEditor, monaco: Monaco) {
    const provider = monaco.languages.registerInlineCompletionsProvider({pattern: "**"}, {
      async provideInlineCompletions(model: editor.ITextModel, position: Position, context: languages.InlineCompletionContext, token: CancellationToken) {
        if (!latest.current.suggestionsEnabled || model !== view.getModel()) return {items: []}
        pending.current?.abort()
        const controller = new AbortController()
        pending.current = controller
        const cancellation = token.onCancellationRequested(() => controller.abort())
        const revision = model.getVersionId()
        try {
          if (context.triggerKind === monaco.languages.InlineCompletionTriggerKind.Automatic)
            await new Promise(resolve => setTimeout(resolve, 850))
          if (controller.signal.aborted || token.isCancellationRequested) return {items: []}
          latest.current.onLoadingChange(true)
          const start = Math.max(1, position.lineNumber - 32)
          const end = Math.min(model.getLineCount(), position.lineNumber + 16)
          const content = model.getValueInRange(new monaco.Range(start, 1, end, model.getLineMaxColumn(end)))
          const response = await fetch("/api/code-completion", {
            method: "POST", signal: controller.signal, headers: {"Content-Type":"application/json"},
            body: JSON.stringify({fileContent: content, cursorLine: position.lineNumber - start,
              cursorColumn: position.column - 1, suggestionType: "completion", languageId: model.getLanguageId(), fileName: model.uri.path}),
          })
          const data = await response.json()
          if (!response.ok) throw new Error(data.error || "Completion unavailable.")
          if (!data.suggestion || controller.signal.aborted || model.isDisposed() || model.getVersionId() !== revision) return {items: []}
          return {items: [{insertText: data.suggestion, range: monaco.Range.fromPositions(position)}]}
        } catch (error) {
          if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "Completion unavailable.", {id: "completion-error"})
          return {items: []}
        } finally {
          cancellation.dispose()
          if (pending.current === controller) latest.current.onLoadingChange(false)
        }
      },
      disposeInlineCompletions() {},
    })
    view.onDidDispose(() => { pending.current?.abort(); provider.dispose() })
  }

  return <div className="relative h-full">
    <Editor height="100%" path={props.activeFile?.id} language={language} value={props.content}
      options={{...defaultEditorOptions, inlineSuggest: {...defaultEditorOptions.inlineSuggest, enabled: props.suggestionsEnabled}}}
      onChange={value => props.onContentChange(value ?? "")}
      onMount={(view, monaco) => {
        configureMonaco(monaco)
        registerSuggestions(view, monaco)
        view.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Space, () => {
          if (latest.current.suggestionsEnabled) view.trigger("keyboard", "editor.action.inlineSuggest.trigger", null)
          else view.trigger("keyboard", "editor.action.triggerSuggest", null)
        })
        view.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => latest.current.onSave())
        view.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyS, () => latest.current.onSaveAll())
      }} />
  </div>
}
