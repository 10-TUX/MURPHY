import type { FileMetadata } from "../../types";

export interface FolderNode {
  kind: "folder";
  name: string;
  path: string;
  children: TreeNode[];
  fileCount: number;
}

export interface FileNode {
  kind: "file";
  name: string;
  path: string;
  file: FileMetadata;
}

export type TreeNode = FolderNode | FileNode;

export function normalizeRepoPath(rawPath: string): string {
  return rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
}

export function getAncestorFolders(rawPath: string): string[] {
  const parts = normalizeRepoPath(rawPath).split("/").filter(Boolean);
  const ancestors: string[] = [];
  for (let i = 1; i < parts.length; i++) {
    ancestors.push(parts.slice(0, i).join("/"));
  }
  return ancestors;
}

export function collectFolderPaths(nodes: TreeNode[]): string[] {
  const paths: string[] = [];
  const walk = (list: TreeNode[]) => {
    for (const node of list) {
      if (node.kind === "folder") {
        paths.push(node.path);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return paths;
}

export function buildFileTree(files: FileMetadata[]): TreeNode[] {
  interface MutableFolder {
    name: string;
    path: string;
    folders: Map<string, MutableFolder>;
    files: FileNode[];
  }

  const root: MutableFolder = {
    name: "",
    path: "",
    folders: new Map(),
    files: [],
  };

  for (const file of files) {
    const normalized = normalizeRepoPath(file.relative_path);
    const parts = normalized.split("/").filter(Boolean);
    if (parts.length === 0) continue;

    let current = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      const folderPath = current.path ? `${current.path}/${seg}` : seg;
      let next = current.folders.get(seg);
      if (!next) {
        next = {
          name: seg,
          path: folderPath,
          folders: new Map(),
          files: [],
        };
        current.folders.set(seg, next);
      }
      current = next;
    }

    current.files.push({
      kind: "file",
      name: parts[parts.length - 1],
      path: normalized,
      file,
    });
  }

  const finalize = (
    folder: MutableFolder,
  ): { nodes: TreeNode[]; count: number } => {
    const folderNodes: FolderNode[] = [];
    let total = folder.files.length;

    const sortedFolders = [...folder.folders.values()].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
    for (const child of sortedFolders) {
      const res = finalize(child);
      total += res.count;
      folderNodes.push({
        kind: "folder",
        name: child.name,
        path: child.path,
        children: res.nodes,
        fileCount: res.count,
      });
    }

    const sortedFiles = [...folder.files].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );

    return { nodes: [...folderNodes, ...sortedFiles], count: total };
  };

  return finalize(root).nodes;
}
