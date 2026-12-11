interface TemplateFileItem {
  filename: string;
  fileExtension: string;
  content: string;
  encoding?: "base64";
}

interface TemplateFolderItem {
  folderName: string;
  items: TemplateItem[];
}

export type TemplateItem = TemplateFileItem | TemplateFolderItem;

interface WebContainerFile {
  file: {
    contents: string | Uint8Array;
  };
}

interface WebContainerDirectory {
  directory: {
    [key: string]: WebContainerFile | WebContainerDirectory;
  };
}

type WebContainerFileSystem = Record<string, WebContainerFile | WebContainerDirectory>;

function isFolder(item: TemplateItem): item is TemplateFolderItem {
  return "items" in item && Array.isArray((item as TemplateFolderItem).items);
}

function fileKey(file: TemplateFileItem): string {
  // Files without an extension (LICENSE, Dockerfile, ...) must keep
  // their plain filename — falling back to `folderName` collides on "undefined".
  return file.fileExtension ? `${file.filename}.${file.fileExtension}` : file.filename;
}

export function transformToWebContainerFormat(template: { folderName: string; items: TemplateItem[] }): WebContainerFileSystem {
  function processItem(item: TemplateItem): WebContainerFile | WebContainerDirectory {
    if (isFolder(item)) {
      // This is a directory
      const directoryContents: WebContainerFileSystem = {};

      item.items.forEach(subItem => {
        const key = isFolder(subItem) ? subItem.folderName : fileKey(subItem);
        directoryContents[key] = processItem(subItem);
      });

      return {
        directory: directoryContents
      };
    } else {
      // This is a file
      return {
        file: {
          contents: item.encoding === "base64" ? Uint8Array.from(atob(item.content), char => char.charCodeAt(0)) : item.content ?? ""
        }
      };
    }
  }

  const result: WebContainerFileSystem = {};

  template.items.forEach(item => {
    const key = isFolder(item) ? item.folderName : fileKey(item);
    result[key] = processItem(item);
  });

  return result;
}
