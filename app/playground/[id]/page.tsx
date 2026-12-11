"use client"

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { usePlayground } from '@/modules/playground/hooks/usePlayground'
import { TooltipProvider } from '@radix-ui/react-tooltip'
import { SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { TemplateFileTree } from '@/modules/playground/components/playground-explorer'
import { useFileExplorer } from '@/modules/playground/hooks/useFileExplorer'
import { TemplateFile, TemplateFolder } from '@/modules/playground/lib/path-to-json'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { AlertCircle, ArrowLeft, FileText, FolderOpen, Save, Settings, X } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable'
import {PlaygroundEditor} from '@/modules/playground/components/playground-editor'
import { useWebContainer } from '@/modules/webcontainers/hooks/useWebContainer'
import WebContainerPreview, { type WebContainerPreviewHandle } from '@/modules/webcontainers/components/webcontainer-preview'
import { useIsMobile } from "@/hooks/use-mobile"
import { mergeFileEdits } from "@/modules/playground/lib/save-tree"
import { resolveContainerPath } from '@/modules/playground/lib'
import { toast } from 'sonner'
import ToggleAI from '@/modules/playground/components/toogle-ai'
import Link from "next/link"

const MainPlaygroundPage = () => {
  const mobile = useIsMobile()
  const { id } = useParams<{ id: string }>()

  const [isPreviewVisible, setIsPreviewVisible] = useState(true)
  const [resetKey, setResetKey] = useState(0)

  const { playgroundData, isLoading, templateData, error, saveTemplateData } = usePlayground(id!)

  const [suggestionsEnabled, setSuggestionsEnabled] = useState(true)
  const [suggestionLoading, setSuggestionLoading] = useState(false)


  const {
    activeFileId,
    closeAllFiles,
    openFile,
    openFiles,
    setTemplateData,
    setActiveFileId,
    setPlaygroundId,
    closeFile,

    handleAddFile,
    handleAddFolder,
    handleDeleteFile,
    handleDeleteFolder,
    handleRenameFile,
    handleRenameFolder,
    updateFileContent
  } = useFileExplorer();

  const {
    serverUrl,
    isLoading:containerLoading,
    error: containerError,
    instance,
    writeFileSync

  } = useWebContainer({templateData})


  const previewRef = useRef<WebContainerPreviewHandle | null>(null);
  const syncTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => { setPlaygroundId(id) }, [id, setPlaygroundId])
  useEffect(() => {
    if (templateData && !openFiles.length) {
      setTemplateData(templateData)
    }
  }, [templateData, setTemplateData, openFiles.length])

  // Does the project's server reload on file writes? `dev` scripts (Next,
  // Vite, tsx --watch, ...) and known HMR servers pick up writes instantly.
  // Plain `node server.js` servers (e.g. the Express starter) don't â€” they
  // must be restarted for edits to take effect.
  const serverWatchesFiles = useCallback(async (): Promise<boolean> => {
    try {
      if (!instance) return false;
      const raw = await instance.fs.readFile("package.json", "utf8");
      const scripts = (JSON.parse(raw as string)?.scripts || {}) as Record<string, string>;
      const cmd = `${scripts.dev ?? ""} ${scripts.start ?? ""} ${scripts.serve ?? ""}`;
      return /watch|nodemon|tsx\s|vite|next(?:\s|$)|react-scripts|vue-cli-service|ng\s+serve/i.test(cmd);
    } catch {
      // Unknown project shape â€” assume HMR so we never disruptively restart.
      return true;
    }
  }, [instance]);

  const restartServerIfNeeded = useCallback(async () => {
    if (!instance) return;
    if (await serverWatchesFiles()) return;
    try {
      await previewRef.current?.restartDevServer();
    } catch (err) {
      console.error("Failed to restart dev server:", err);
    }
  }, [instance, serverWatchesFiles]);

  // Writes editor content into the running WebContainer (no DB write).
  // HMR servers refresh from this; non-watching servers are restarted.
  const syncFileToContainer = useCallback(async (containerPath: string, content: string) => {
    if (!instance || !writeFileSync) return;
    try {
      await writeFileSync(containerPath, content);
      await restartServerIfNeeded();
    } catch (err) {
      console.error("Live sync to WebContainer failed:", err);
    }
  }, [instance, writeFileSync, restartServerIfNeeded]);

  // Live sync: push edits to the container ~1s after the user stops typing,
  // so the preview refreshes without requiring an explicit save. DB
  // persistence still happens only on save.
  const handleEditorChange = useCallback((fileId: string, value: string) => {
    updateFileContent(fileId, value);
    const state = useFileExplorer.getState();
    const file = state.openFiles.find((f) => f.id === fileId);
    if (!file || !instance) return;
    const containerPath = resolveContainerPath(file);
    clearTimeout(syncTimers.current.get(fileId));
    syncTimers.current.set(fileId, setTimeout(() => {
      syncTimers.current.delete(fileId);
      if (!useFileExplorer.getState().openFiles.some(open => open.id === fileId)) return;
      void syncFileToContainer(containerPath, value);
    }, 1000));
  }, [updateFileContent, instance, syncFileToContainer]);

  // Drop any pending live-sync on unmount (container is torn down anyway).
  useEffect(() => {
    const timers = syncTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const wrappedHandleAddFile = useCallback(
    (newFile: TemplateFile, parentPath: string) => {
      return handleAddFile(
        newFile,
        parentPath,
        writeFileSync!,
        instance,
        saveTemplateData
      );
    },
    [handleAddFile, writeFileSync, instance, saveTemplateData]
  );

  const wrappedHandleAddFolder = useCallback(
    (newFolder: TemplateFolder, parentPath: string) => {
      return handleAddFolder(newFolder, parentPath, instance, saveTemplateData);
    },
    [handleAddFolder, instance, saveTemplateData]
  );

  const wrappedHandleDeleteFile = useCallback(
    (file: TemplateFile, parentPath: string) => {
      return handleDeleteFile(file, parentPath, saveTemplateData, instance);
    },
    [handleDeleteFile, saveTemplateData, instance]
  );

  const wrappedHandleDeleteFolder = useCallback(
    (folder: TemplateFolder, parentPath: string) => {
      return handleDeleteFolder(folder, parentPath, saveTemplateData, instance);
    },
    [handleDeleteFolder, saveTemplateData, instance]
  );

  const wrappedHandleRenameFile = useCallback(
    (
      file: TemplateFile,
      newFilename: string,
      newExtension: string,
      parentPath: string
    ) => {
      return handleRenameFile(
        file,
        newFilename,
        newExtension,
        parentPath,
        saveTemplateData, instance
      );
    },
    [handleRenameFile, saveTemplateData, instance]
  );

  const wrappedHandleRenameFolder = useCallback(
    (folder: TemplateFolder, newFolderName: string, parentPath: string) => {
      return handleRenameFolder(
        folder,
        newFolderName,
        parentPath,
        saveTemplateData, instance
      );
    },
    [handleRenameFolder, saveTemplateData, instance]
  );
  

  const activeFile = openFiles.find(file => file.id === activeFileId) || null
  const hasUnsavedChanges = openFiles.some((file) => file.hasUnsavedChanges)

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [hasUnsavedChanges])

  const handleFileSelect = (file: TemplateFile, path: string) => {
    openFile(file, path)
  }

  const saving = useRef(false)
  const saveFiles = useCallback(async (all: boolean) => {
    const state = useFileExplorer.getState()
    if (saving.current || state.playgroundId !== id || !state.templateData) return
    const files = state.openFiles.filter(f => f.hasUnsavedChanges && (all || f.id === state.activeFileId))
    if (!files.length) return
    saving.current = true
    try {
      const tree = mergeFileEdits(state.templateData, files)
      await saveTemplateData(tree)
      const current = useFileExplorer.getState()
      if (current.playgroundId !== id) return
      current.setTemplateData(tree)
      current.setOpenFiles(current.openFiles.map(f => {
        const saved = files.find(entry => entry.id === f.id)
        return saved ? { ...f, originalContent: saved.content, hasUnsavedChanges: f.content !== saved.content } : f
      }))
      toast.success(files.length === 1 ? "File saved" : files.length + " files saved")
      if (instance) {
        try {
          await Promise.all(files.map(f => writeFileSync(f.id, current.openFiles.find(open => open.id === f.id)?.content ?? f.content)))
          await restartServerIfNeeded()
        } catch { toast.warning("Saved to workspace. Reset preview to refresh it.") }
      }
    } catch { toast.error("Save failed. Your edits are still open.") }
    finally { saving.current = false }
  }, [id, instance, restartServerIfNeeded, saveTemplateData, writeFileSync])
  const handleSave = useCallback(() => saveFiles(false), [saveFiles])
  const handleSaveAll = useCallback(() => saveFiles(true), [saveFiles])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) =>{
      const key = e.key.toLowerCase();
      // Monaco owns save shortcuts while the editor has focus. Its command
      // writes the latest model value before this page-level fallback runs.
      if ((e.target as HTMLElement | null)?.closest(".monaco-editor")) {
        return;
      }
      // Save active file: Ctrl+S
      if(e.ctrlKey && !e.shiftKey && key === 's'){
        e.preventDefault();
        void handleSave();
      }
      // Save all: Ctrl+Shift+S
      if(e.ctrlKey && e.shiftKey && key === 's'){
        e.preventDefault();
        void handleSaveAll();
      }
    }
    window.addEventListener('keydown',handleKeyDown)
    return () => window.removeEventListener('keydown',handleKeyDown)
  },[handleSave, handleSaveAll])

  const projectsLink = <Link href="/dashboard" className="projects-return" onNavigate={event => {
    if (hasUnsavedChanges && !window.confirm("Leave this playground and discard unsaved edits?")) event.preventDefault()
  }}><ArrowLeft size={15} aria-hidden="true" /> All projects</Link>

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] p-4">
        {projectsLink}
        <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
        <h2 className="text-xl font-semibold text-red-600 mb-2">
          Something went wrong
        </h2>
        <p className="text-muted-foreground mb-4">{error}</p>
        <Button onClick={() => window.location.reload()} variant="destructive">
          Try Again
        </Button>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] p-4">
        <div className="w-full max-w-md p-6 rounded-xl bg-card shadow-sm border">
          <h2 className="text-xl font-semibold mb-6 text-center">
            Loading Playground
          </h2>
          <div className="mb-8">
            <p role="status">Opening your files…</p>
            {projectsLink}
          </div>
        </div>
      </div>
    );
  }

    // No template data
  if (!templateData) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] p-4">
        {projectsLink}
        <FolderOpen className="h-12 w-12 text-amber-500 mb-4" />
        <h2 className="text-xl font-semibold text-amber-600 mb-2">
          No template data available
        </h2>
        <Button onClick={() => window.location.reload()} variant="outline">
          Reload Template
        </Button>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <>
        <TemplateFileTree
          data={templateData!}
          onFileSelect={handleFileSelect}
          selectedFile={activeFile ?? undefined}
          title="File Explorer"
          onAddFile={wrappedHandleAddFile}
          onAddFolder={wrappedHandleAddFolder}
          onDeleteFile={wrappedHandleDeleteFile}
          onDeleteFolder={wrappedHandleDeleteFolder}
          onRenameFile={wrappedHandleRenameFile}
          onRenameFolder={wrappedHandleRenameFolder}
        />
        <SidebarInset className="h-dvh min-w-0">
          <header className='editor-toolbar flex min-h-16 flex-wrap shrink-0 items-center gap-2 border-b px-2 py-2 sm:px-4'>
            {projectsLink}
            <SidebarTrigger className='-ml-1' />
            <Separator orientation='vertical' className='mr-2 h-4' />
            <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
              <div className='flex min-w-0 flex-1 flex-col'>
                <h1 className='truncate text-sm font-medium'>
                  {playgroundData?.title || "Code Playground"}
                </h1>
                <p className='font-mono text-xs text-muted-foreground'>
                  {openFiles.length} open
                  {hasUnsavedChanges && " Unsaved Changes"}

                </p>
              </div>


              <div className='editor-actions flex flex-wrap items-center gap-1'>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSave()}
                      disabled={!activeFile?.hasUnsavedChanges}
                    >
                      <Save className="h-4 w-4" /> Save file
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Save (Ctrl+S)</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleSaveAll}
                      disabled={!hasUnsavedChanges}
                    >
                      <Save className="h-4 w-4" /> Save all
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Save All(Ctrl+Shift+S)</TooltipContent>
                </Tooltip>

                <ToggleAI
                  isEnabled={suggestionsEnabled}
                  onToggle={setSuggestionsEnabled}
                  suggestionLoading={suggestionLoading}
                />

                <DropdownMenu>
                  <DropdownMenuTrigger
                   asChild>
                    <Button aria-label="Workspace settings" size="sm" variant="outline">
                      <Settings className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => setIsPreviewVisible(!isPreviewVisible)}
                    >
                      {isPreviewVisible ? "Hide" : "Show"} Preview
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        setResetKey((k) => k + 1);
                      }}
                    >
                      Reset Preview
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={closeAllFiles}>
                      Close All Files
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

              </div>
            </div>
          </header>

      <div className='min-h-0 flex-1'>
        {
          openFiles.length > 0 ? (
            <div className='h-full flex flex-col'>
              <div className='border-b bg-sidebar'>
                  <Tabs value={activeFileId || ""} onValueChange={setActiveFileId}>
                    <div className="flex items-center justify-between px-4 py-2">
                      <TabsList className="h-auto max-w-full justify-start gap-1 overflow-x-auto bg-transparent p-0">
                        {openFiles.map((file) => (
                          <div key={file.id} className="inline-flex shrink-0 items-center rounded-md border bg-background">
                            <TabsTrigger value={file.id} title={file.id} className="h-8 gap-2 px-2">
                              <FileText className="size-3" />
                              {[file.filename, file.fileExtension].filter(Boolean).join(".")}
                              {file.hasUnsavedChanges && <span aria-label="Unsaved changes" className="size-2 rounded-full bg-amber-500" />}
                            </TabsTrigger>
                            <button type="button" aria-label={"Close " + file.id} onClick={() => closeFile(file.id)}
                              className="rounded p-1 text-muted-foreground hover:bg-muted focus-visible:ring-2">
                              <X className="size-3" />
                            </button>
                          </div>
                        ))}
                      </TabsList>

                      {openFiles.length > 1 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={closeAllFiles}
                          className="h-6 px-2 text-xs"
                        >
                          Close All
                        </Button>
                      )}
                    </div>
                  </Tabs>
              </div>
              <div className='flex-1'>
                <ResizablePanelGroup direction={mobile ? "vertical" : "horizontal"} className="h-full">
                  <ResizablePanel defaultSize={isPreviewVisible ? 50 : 100}>
                    <PlaygroundEditor
                      activeFile={activeFile ?? undefined}
                      content={activeFile?.content || ""}
                      onSave={() => handleSave()}
                      onContentChange={(value) =>
                        activeFileId && handleEditorChange(activeFileId, value)
                      }
                      suggestionsEnabled={suggestionsEnabled}
                      onLoadingChange={setSuggestionLoading}
                      onSaveAll={handleSaveAll}
                    />
                  </ResizablePanel>

                    {
                      isPreviewVisible && (
                        <>
                          <ResizableHandle />
                          <ResizablePanel defaultSize={50} >
                            <WebContainerPreview
                            ref={previewRef}
                            templateData={templateData!}
                            instance={instance}
                            writeFileSync={writeFileSync}
                            isLoading={containerLoading}
                            error={containerError}
                            serverUrl={serverUrl ?? ""}
                            forceResetup={resetKey}
                            />

                          </ResizablePanel>
                        </>
                      )
                    }

                </ResizablePanelGroup>
              </div>
            </div>
          ) : (
            <div className='flex flex-col h-full items-center justify-center text-muted-foreground gap-4'>
              <FileText className='h-16 w-16 text-primary/55'/>
              <div className='text-center'>
                <p className='text-lg font-medium'>Open a file to start editing</p>
                <p className='text-sm text-muted-foreground'>Select a file from the explorer to start editing.</p>
              </div>
            </div>
          )
        }
      </div>

        </SidebarInset>
      </>
    </TooltipProvider>
  )
}

export default function PlaygroundRoute() {
  const { id } = useParams<{ id: string }>()
  return <MainPlaygroundPage key={id} />
}