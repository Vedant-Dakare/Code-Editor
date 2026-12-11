import { create } from "zustand";
import { toast } from "sonner";

import { isProjectTree } from "../lib/validate-tree";
import { TemplateFile, TemplateFolder } from "../lib/path-to-json";

import type { WebContainer } from "@webcontainer/api";

interface OpenFile extends TemplateFile {
  id: string;
  hasUnsavedChanges: boolean;
  content: string;
  originalContent: string;
}

interface FileExplorerState {
  playgroundId: string;
  templateData: TemplateFolder | null;
  openFiles: OpenFile[];
  activeFileId: string | null;
  editorContent: string;

  //   Setter Functions
  setPlaygroundId: (id: string) => void;
  setTemplateData: (data: TemplateFolder | null) => void;
  setEditorContent: (content: string) => void;
  setOpenFiles: (files: OpenFile[]) => void;
  setActiveFileId: (fileId: string | null) => void;

  //   Functions
  openFile: (file: TemplateFile, parentPath: string) => void;
  closeFile: (fileId: string) => void;
  closeAllFiles: () => void;

  // File explorer methods
   handleAddFile: (
    newFile: TemplateFile,
    parentPath: string,
    writeFileSync: (filePath: string, content: string) => Promise<void>,
    instance: WebContainer | null,
    saveTemplateData: (data: TemplateFolder) => Promise<void>,
    runtime?: WebContainer | null
  ) => Promise<void>;

  handleAddFolder: (
    newFolder: TemplateFolder, 
    parentPath: string, 
    instance: WebContainer | null,
    saveTemplateData: (data: TemplateFolder) => Promise<void>,
    runtime?: WebContainer | null
  ) => Promise<void>;

  handleDeleteFile: (
    file: TemplateFile, 
    parentPath: string, 
    saveTemplateData: (data: TemplateFolder) => Promise<void>,
    runtime?: WebContainer | null
  ) => Promise<void>;
  handleDeleteFolder: (
    folder: TemplateFolder,
    parentPath: string,
    saveTemplateData: (data: TemplateFolder) => Promise<void>,
    runtime?: WebContainer | null
  ) => Promise<void>;
  handleRenameFile: (
    file: TemplateFile,
    newFilename: string,
    newExtension: string,
    parentPath: string,
    saveTemplateData: (data: TemplateFolder) => Promise<void>,
    runtime?: WebContainer | null
  ) => Promise<void>;
  handleRenameFolder: (
    folder: TemplateFolder,
    newFolderName: string,
    parentPath: string,
    saveTemplateData: (data: TemplateFolder) => Promise<void>,
    runtime?: WebContainer | null
  ) => Promise<void>;
  
  updateFileContent: (fileId: string, content: string) => void;
}

type Item = TemplateFile | TemplateFolder
const nameOf = (item: Item) => "folderName" in item ? item.folderName : [item.filename, item.fileExtension].filter(Boolean).join(".")
const join = (parent: string, name: string) => parent ? parent + "/" + name : name

export const useFileExplorer = create<FileExplorerState>((set, get) => {
  async function change(parent: string, previous: Item | null, next: Item | null,
    save: (tree: TemplateFolder) => Promise<void>, runtime?: WebContainer | null) {
    const {templateData, playgroundId} = get()
    if (!templateData) return
    const tree = structuredClone(templateData)
    const oldPath = previous && join(parent, nameOf(previous))
    const newPath = next && join(parent, nameOf(next))
    try {
      let folder = tree
      for (const part of parent.split("/").filter(Boolean)) {
        const child = folder.items.find(item => "folderName" in item && item.folderName === part)
        if (!child || !("items" in child)) throw new Error("Folder unavailable")
        folder = child
      }
      if (previous) {
        const index = folder.items.findIndex(item => nameOf(item) === nameOf(previous))
        if (index < 0) throw new Error("File or folder unavailable")
        folder.items.splice(index, 1, ...(next ? [next] : []))
      } else if (next) folder.items.push(next)
      if (!isProjectTree(tree)) throw new Error("Choose a unique, valid file or folder name")
      await save(tree)
      if (get().playgroundId !== playgroundId) return
      set(state => {
        const files = state.openFiles.flatMap(file => {
          if (!oldPath || (file.id !== oldPath && !file.id.startsWith(oldPath + "/"))) return [file]
          if (!next || !newPath) return []
          return [{ ...file, ...("filename" in next ? {filename: next.filename, fileExtension: next.fileExtension} : {}),
            id: newPath + file.id.slice(oldPath.length) }]
        })
        const active = state.activeFileId
        const currentId = oldPath && newPath && active && (active === oldPath || active.startsWith(oldPath + "/"))
          ? newPath + active.slice(oldPath.length) : active
        return {templateData: tree, openFiles: files, activeFileId: files.some(f => f.id === currentId) ? currentId : files.at(-1)?.id ?? null}
      })
      if (!previous && next && "filename" in next) get().openFile(next, parent)
      if (runtime) {
        try {
          if (oldPath && newPath && oldPath !== newPath) await runtime.fs.rename(oldPath, newPath)
          else if (oldPath && !newPath) await runtime.fs.rm(oldPath, { recursive: true, force: true })
          else if (!previous && next && newPath) {
            if ("folderName" in next) await runtime.fs.mkdir(newPath, {recursive: true})
            else await runtime.fs.writeFile(newPath, next.content)
          }
        } catch { toast.warning("Saved. Refresh the playground to synchronize the preview.") }
      }
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Could not save the file tree") }
  }
  return ({
  templateData: null,
  playgroundId: "",
  openFiles: [] satisfies OpenFile[],
  activeFileId: null,
  editorContent: "",

  setTemplateData: (data) => set({ templateData: data }),
  setPlaygroundId(id) {
    if (id !== get().playgroundId) set({ playgroundId: id, templateData: null, openFiles: [], activeFileId: null, editorContent: "" });
  },
  setEditorContent: (content) => set({ editorContent: content }),
  setOpenFiles: (files) => set({ openFiles: files }),
  setActiveFileId: (fileId) => set({ activeFileId: fileId }),

  openFile: (file, parentPath) => {
    const fileId = [parentPath, [file.filename, file.fileExtension].filter(Boolean).join(".")].filter(Boolean).join("/");
    const { openFiles } = get();
    const existingFile = openFiles.find((f) => f.id === fileId);

    if (existingFile) {
      set({ activeFileId: fileId, editorContent: existingFile.content });
      return;
    }

    const newOpenFile: OpenFile = {
      ...file,
      id: fileId,
      hasUnsavedChanges: false,
      content: file.content || "",
      originalContent: file.content || "",
    };

    set((state) => ({
      openFiles: [...state.openFiles, newOpenFile],
      activeFileId: fileId,
      editorContent: file.content || "",
    }));
  },

  closeFile:(fileId)=>{
    const {openFiles , activeFileId} = get();
     if (openFiles.some(f => f.id === fileId && f.hasUnsavedChanges) && !window.confirm("Discard unsaved changes in this file?")) return;
     const newFiles = openFiles.filter((f) => f.id !== fileId);

      // If we're closing the active file, switch to another file or clear active
    let newActiveFileId = activeFileId;
    let newEditorContent = get().editorContent;

    if(activeFileId === fileId){
        if(newFiles.length > 0){
              const lastFile = newFiles[newFiles.length - 1];
        newActiveFileId = lastFile.id;
        newEditorContent = lastFile.content;
        }
        else{
            newActiveFileId = null;
            newEditorContent = "";
        }
    }

    set({
        openFiles:newFiles,
        activeFileId:newActiveFileId,
        editorContent:newEditorContent
    })
    
  },
    closeAllFiles: () => {
    if (get().openFiles.some(f => f.hasUnsavedChanges) && !window.confirm("Discard unsaved changes in open files?")) return;
    set({
      openFiles: [],
      activeFileId: null,
      editorContent: "",
    });
  },

  handleAddFile: (file, parent, _write, runtime, save) => change(parent, null, file, save, runtime),
  handleAddFolder: (folder, parent, runtime, save) => change(parent, null, folder, save, runtime),
  handleDeleteFile: (file, parent, save, runtime) => change(parent, file, null, save, runtime),
  handleDeleteFolder: (folder, parent, save, runtime) => change(parent, folder, null, save, runtime),
  handleRenameFile: (file, filename, fileExtension, parent, save, runtime) =>
    change(parent, file, {...file, filename, fileExtension}, save, runtime),
  handleRenameFolder: (folder, folderName, parent, save, runtime) =>
    change(parent, folder, {...folder, folderName}, save, runtime),
 updateFileContent: (fileId, content) => {
    set((state) => ({
      openFiles: state.openFiles.map((file) =>
        file.id === fileId
          ? {
              ...file,
              content,
              hasUnsavedChanges: content !== file.originalContent,
            }
          : file
      ),
      editorContent:
        fileId === state.activeFileId ? content : state.editorContent,
    }));
  },

})});
