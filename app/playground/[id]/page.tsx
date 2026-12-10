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
import { AlertCircle, Bot, FileText, FolderOpen, Save, Settings, X } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable'
import {PlaygroundEditor} from '@/modules/playground/components/playground-editor'
import { useWebContainer } from '@/modules/webcontainers/hooks/useWebContainer'
import WebContainerPreview, { type WebContainerPreviewHandle } from '@/modules/webcontainers/components/webcontainer-preview'
import LoadingStep from '@/modules/playground/components/loader'
import { resolveContainerPath } from '@/modules/playground/lib'
import { toast } from 'sonner'
import ToggleAI from '@/modules/playground/components/toogle-ai'
import { useAISuggestions } from '@/modules/playground/hooks/useAISuggesstion'

const MainPlaygroundPage = () => {
  const { id } = useParams<{ id: string }>()

  const [isPreviewVisible, setIsPreviewVisible] = useState(true)
  const [resetKey, setResetKey] = useState(0)

  const { playgroundData, isLoading, templateData, error, saveTemplateData } = usePlayground(id!)

  const aiSuggestions = useAISuggestions()


  const {
    activeFileId,
    closeAllFiles,
    openFile,
    openFiles,
    setTemplateData,
    setActiveFileId,
    setPlaygroundId,
    setOpenFiles,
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
    // @ts-ignore
  } = useWebContainer({templateData})

  const lastSyncedContent = useRef<Map<string, string>>(new Map());
  const previewRef = useRef<WebContainerPreviewHandle | null>(null);
  const syncTimer = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => { setPlaygroundId(id) }, [id, setPlaygroundId])
  useEffect(() => {
    if (templateData && !openFiles.length) {
      setTemplateData(templateData)
    }
  }, [templateData, setTemplateData, openFiles.length])

  // Does the project's server reload on file writes? `dev` scripts (Next,
  // Vite, tsx --watch, ...) and known HMR servers pick up writes instantly.
  // Plain `node server.js` servers (e.g. the Express starter) don't — they
  // must be restarted for edits to take effect.
  const serverWatchesFiles = useCallback(async (): Promise<boolean> => {
    try {
      if (!instance) return false;
      const raw = await instance.fs.readFile("package.json", "utf8");
      const scripts = (JSON.parse(raw as string)?.scripts || {}) as Record<string, string>;
      const cmd = `${scripts.dev ?? ""} ${scripts.start ?? ""} ${scripts.serve ?? ""}`;
      return /watch|nodemon|tsx\s|vite|next(?:\s|$)|react-scripts|vue-cli-service|ng\s+serve/i.test(cmd);
    } catch {
      // Unknown project shape — assume HMR so we never disruptively restart.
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
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      void syncFileToContainer(containerPath, value);
    }, 1000);
  }, [updateFileContent, instance, syncFileToContainer]);

  // Drop any pending live-sync on unmount (container is torn down anyway).
  useEffect(() => () => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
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
      return handleDeleteFile(file, parentPath, saveTemplateData);
    },
    [handleDeleteFile, saveTemplateData]
  );

  const wrappedHandleDeleteFolder = useCallback(
    (folder: TemplateFolder, parentPath: string) => {
      return handleDeleteFolder(folder, parentPath, saveTemplateData);
    },
    [handleDeleteFolder, saveTemplateData]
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
        saveTemplateData
      );
    },
    [handleRenameFile, saveTemplateData]
  );

  const wrappedHandleRenameFolder = useCallback(
    (folder: TemplateFolder, newFolderName: string, parentPath: string) => {
      return handleRenameFolder(
        folder,
        newFolderName,
        parentPath,
        saveTemplateData
      );
    },
    [handleRenameFolder, saveTemplateData]
  );
  

  const activeFile = openFiles.find(file => file.id === activeFileId) || null
  const hasUnsavedChanges = openFiles.some((file) => file.hasUnsavedChanges)

  const handleFileSelect = (file: TemplateFile) => {
    openFile(file)
  }

  const handleSave = useCallback(async(fileId?:string, opts?: { restart?: boolean }) => {
    const targetFile = fileId || activeFileId
    if(!targetFile) return ;

    const fileToSave = openFiles.find((f) => f.id === targetFile);
    if(!fileToSave)return ;

    const latestTemplateData = useFileExplorer.getState().templateData
    if(!latestTemplateData)return ;

    // A manual save supersedes any pending debounced live-sync for this file.
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }

    try {
      // The open-file id IS the container-relative path (e.g. `src/App.tsx`),
      // so same-named files in different folders resolve to the right file —
      // matching by filename alone (as before) could update the wrong one.
      const containerPath = resolveContainerPath(fileToSave);
      const pathParts = containerPath.split("/").filter(Boolean);

      const updatedTemplateData = JSON.parse(
        JSON.stringify(latestTemplateData)
      );

      // @ts-ignore
          const updateFileByPath = (items: any[], parts: string[]): any[] =>
            // @ts-ignore
          items.map((item) => {
            if ("folderName" in item) {
              if (parts.length > 1 && item.folderName === parts[0]) {
                return { ...item, items: updateFileByPath(item.items, parts.slice(1)) };
              }
              return item;
            }
            const key = `${item.filename}${item.fileExtension ? `.${item.fileExtension}` : ""}`;
            if (parts.length === 1 && key === parts[0]) {
              return { ...item, content: fileToSave.content };
            }
            return item;
          });
        updatedTemplateData.items = updateFileByPath(
          updatedTemplateData.items,
          pathParts
        );

        // Sync with WebContainer (creates parent folders as needed)
        if (writeFileSync) {
          await writeFileSync(containerPath, fileToSave.content);
          lastSyncedContent.current.set(fileToSave.id, fileToSave.content);
        }

        // Plain `node` servers don't watch files — restart so the save applies.
        if (opts?.restart !== false) {
          await restartServerIfNeeded();
        }

        await saveTemplateData(updatedTemplateData);
        setTemplateData(updatedTemplateData);

        // Update open files
        const updatedOpenFiles = openFiles.map((f) =>
          f.id === targetFile
            ? {
                ...f,
                content: fileToSave.content,
                originalContent: fileToSave.content,
                hasUnsavedChanges: false,
              }
            : f
        );
        setOpenFiles(updatedOpenFiles);

        toast.success(
          `Saved ${fileToSave.filename}.${fileToSave.fileExtension}`
        );

    } catch (error) {
         console.error("Error saving file:", error);
        toast.error(
          `Failed to save ${fileToSave.filename}.${fileToSave.fileExtension}`
        );
        throw error;
      }
  },[
    activeFileId,
    openFiles,
    writeFileSync,
    saveTemplateData,
    setTemplateData,
    setOpenFiles,
    restartServerIfNeeded
  ])

   const handleSaveAll = useCallback(async () => {
    const unsavedFiles = openFiles.filter((f) => f.hasUnsavedChanges);

    if (unsavedFiles.length === 0) {
      toast.info("No unsaved changes");
      return;
    }

    try {
      // Save all files first, then restart the server once (instead of once
      // per file) for non-watching servers like plain Express.
      await Promise.all(unsavedFiles.map((f) => handleSave(f.id, { restart: false })));
      await restartServerIfNeeded();
      toast.success(`Saved ${unsavedFiles.length} file(s)`);
    } catch (error) {
      toast.error("Failed to save some files");
    }
  }, [openFiles, handleSave, restartServerIfNeeded]);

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

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] p-4">
        <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
        <h2 className="text-xl font-semibold text-red-600 mb-2">
          Something went wrong
        </h2>
        <p className="text-gray-600 mb-4">{error}</p>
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
        <div className="w-full max-w-md p-6 rounded-lg shadow-sm border">
          <h2 className="text-xl font-semibold mb-6 text-center">
            Loading Playground
          </h2>
          <div className="mb-8">
            <LoadingStep
              currentStep={1}
              step={1}
              label="Loading playground data"
            />
            <LoadingStep
              currentStep={2}
              step={2}
              label="Setting up environment"
            />
            <LoadingStep currentStep={3} step={3} label="Ready to code" />
          </div>
        </div>
      </div>
    );
  }

    // No template data
  if (!templateData) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] p-4">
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
        <SidebarInset>
          <header className='flex h-16 shrink-0 items-center gap-2 border-b px-4'>
            <SidebarTrigger className='-ml-1' />
            <Separator orientation='vertical' className='mr-2 h-4' />
            <div className='flex flex-1 items-center gap-2'>
              <div className='flex flex-col flex-1'>
                <h1 className=' text-sm font-medium'>
                  {playgroundData?.title || "Code Playground"}
                </h1>
                <p className='text-xs text-muted-foreground'>
                  {openFiles.length} File(s) Open
                  {hasUnsavedChanges && " Unsaved Changes"}

                </p>
              </div>


              <div className='flex items-center gap-1'>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSave()}
                      disabled={!hasUnsavedChanges}
                    >
                      <Save className="h-4 w-4" /> All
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
                      <Save className="h-4 w-4" /> All
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Save All(Ctrl+Shift+S)</TooltipContent>
                </Tooltip>

                <ToggleAI
                  isEnabled={aiSuggestions.isEnabled}
                  onToggle={aiSuggestions.toggleEnabled}
                  suggestionLoading={aiSuggestions.isLoading}
                />

                <DropdownMenu>
                  <DropdownMenuTrigger
                   asChild>
                    <Button size="sm" variant="outline">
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

      <div className='h-[calc(100vh-4rem)]'>
        {
          openFiles.length > 0 ? (
            <div className='h-full flex flex-col'>
              <div className='border-b bg-muted/30'>
                  <Tabs value={activeFileId || ""} onValueChange={setActiveFileId}>
                    <div className="flex items-center justify-between px-4 py-2">
                      <TabsList className="h-8 bg-transparent p-0">
                        {openFiles.map((file) => (
                          <TabsTrigger
                            key={file.id}
                            value={file.id}
                            className="relative h-8 px-3 data-[state=active]:bg-background data-[state=active]:shadow-sm group"
                          >
                            <div className="flex items-center gap-2">
                              <FileText className="h-3 w-3" />
                              <span>
                                {file.filename}.{file.fileExtension}
                              </span>
                              {file.hasUnsavedChanges && (
                                <span className="h-2 w-2 rounded-full bg-orange-500" />
                              )}
                              <span
                                className="ml-2 h-4 w-4 hover:bg-destructive hover:text-destructive-foreground rounded-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  closeFile(file.id);
                                }}
                              >
                                <X className="h-3 w-3" />
                              </span>
                            </div>
                          </TabsTrigger>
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
                <ResizablePanelGroup direction="horizontal" className="h-full">
                  <ResizablePanel defaultSize={isPreviewVisible ? 50 : 100}>
                    <PlaygroundEditor
                      activeFile={activeFile ?? undefined}
                      content={activeFile?.content || ""}
                      onSave={() => handleSave()}
                      onContentChange={(value) =>
                        activeFileId && handleEditorChange(activeFileId, value)
                      }
                      suggestion = {aiSuggestions.suggestion}
                      suggestionLoading={aiSuggestions.isLoading}
                      suggestionPosition={aiSuggestions.position}
                      onAcceptSuggestion={(editor,monaco) => aiSuggestions.accepttSuggestion(editor,monaco)}
                      onRejectSuggestion = {(editor) => aiSuggestions.rejectSuggestion(editor)}
                      onTriggerSuggestion = {(type,editor) => aiSuggestions.fetchSuggestion(type,editor)}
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
              <FileText className='h-16 w-16 text-gray-300'/>
              <div className='text-center'>
                <p className='text-lg font-medium'>No Files Open</p>
                <p className='text-sm text-gray-500'>Select a file form sidebar to start editing</p>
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

export default MainPlaygroundPage