import { TemplateFile, TemplateFolder } from "./path-to-json";

export function findFilePath(
  file: TemplateFile,
  folder: TemplateFolder,
  pathSoFar: string[] = []
): string | null {
  for (const item of folder.items) {
    if ("folderName" in item) {
      const res = findFilePath(file, item, [...pathSoFar, item.folderName]);
      if (res) return res;
    } else {
      if (
        item.filename === file.filename &&
        item.fileExtension === file.fileExtension
      ) {
        return [
          ...pathSoFar,
          item.filename + (item.fileExtension ? "." + item.fileExtension : ""),
        ].join("/");
      }
    }
  }
  return null;
}



/**
 * Generates a unique file ID based on file location in folder structure
 * @param file The template file
 * @param rootFolder The root template folder containing all files
 * @returns A unique file identifier including full path
 */
export const generateFileId = (file: TemplateFile, rootFolder: TemplateFolder): string => {
  // findFilePath already returns the full container-relative path including
  // the filename (e.g. `src/App.tsx`), so it is the id as-is. (Appending the
  // filename again would produce broken ids like `src/App.tsx/App.tsx`.)
  const path = findFilePath(file, rootFolder)?.replace(/^\/+/, '');

  if (path) return path;

  // File not found in the tree (e.g. just created) — fall back to bare name.
  const extension = file.fileExtension?.trim();
  return `${file.filename}${extension ? `.${extension}` : ''}`;
}

/**
 * Resolves the container-relative path (e.g. `src/App.tsx`) for an open file.
 * Open file ids are path-based (see generateFileId), so the id itself is the
 * path. The trailing-segment strip additionally tolerates ids built by the
 * old doubled format (`src/App.tsx/App.tsx`).
 */
export const resolveContainerPath = (file: { id: string; filename: string; fileExtension: string }): string => {
  const fileName = file.filename + (file.fileExtension ? `.${file.fileExtension}` : "");
  const containerPath = file.id.replace(/^\/+/, "");
  const dupSuffix = `/${fileName}`;
  if (containerPath.endsWith(dupSuffix)) {
    const stripped = containerPath.slice(0, -dupSuffix.length);
    if (stripped === "" || stripped.endsWith(fileName)) {
      return stripped || fileName;
    }
  }
  return containerPath || fileName;
}