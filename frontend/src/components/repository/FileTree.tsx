import { useMemo } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
} from "lucide-react";
import type { FileMetadata } from "../../types";
import {
  buildFileTree,
  normalizeRepoPath,
  type TreeNode,
} from "./fileTreeUtils";
import "./FileTree.css";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileIcon({ extension }: { extension: string }) {
  const ext = extension.toLowerCase();
  if (ext === ".json" || ext === ".toml" || ext === ".yaml" || ext === ".yml") {
    return <FileJson size={13} className="ft-icon ft-icon-data" aria-hidden="true" />;
  }
  if (ext === ".md" || ext === ".txt" || ext === ".rst") {
    return <FileText size={13} className="ft-icon ft-icon-doc" aria-hidden="true" />;
  }
  return <FileCode2 size={13} className="ft-icon ft-icon-code" aria-hidden="true" />;
}

interface FileTreeProps {
  files: FileMetadata[];
  expandedPaths: Set<string>;
  forceExpandAll?: boolean;
  activePath?: string | null;
  highlightedPath?: string | null;
  emptyMessage: string;
  onToggleFolder: (folderPath: string) => void;
  onSelectFile: (relativePath: string) => void;
}

function FileTree({
  files,
  expandedPaths,
  forceExpandAll = false,
  activePath = null,
  highlightedPath = null,
  emptyMessage,
  onToggleFolder,
  onSelectFile,
}: FileTreeProps) {
  const tree = useMemo(() => buildFileTree(files), [files]);

  const normalizedActive = activePath ? normalizeRepoPath(activePath) : null;
  const normalizedHighlight = highlightedPath
    ? normalizeRepoPath(highlightedPath)
    : null;

  if (tree.length === 0) {
    return <div className="repo-file-empty">{emptyMessage}</div>;
  }

  const renderNodes = (nodes: TreeNode[], depth: number) =>
    nodes.map((node) => {
      if (node.kind === "folder") {
        const isOpen = forceExpandAll || expandedPaths.has(node.path);
        return (
          <li key={`dir:${node.path}`} role="treeitem" aria-expanded={isOpen}>
            <button
              type="button"
              className="ft-row ft-folder"
              style={{ paddingLeft: `${8 + depth * 14}px` }}
              onClick={() => onToggleFolder(node.path)}
              title={`${node.path}/ (${node.fileCount} files)`}
            >
              {depth > 0 && (
                <span className="ft-guides" aria-hidden="true">
                  {Array.from({ length: depth }).map((_, i) => (
                    <i key={i} style={{ left: `${14 + i * 14}px` }} />
                  ))}
                </span>
              )}
              <span className="ft-chevron" aria-hidden="true">
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </span>
              {isOpen ? (
                <FolderOpen size={13} className="ft-icon ft-icon-folder" aria-hidden="true" />
              ) : (
                <Folder size={13} className="ft-icon ft-icon-folder" aria-hidden="true" />
              )}
              <span className="ft-name">{node.name}</span>
              <span className="ft-meta">{node.fileCount}</span>
            </button>
            {isOpen && (
              <ul className="ft-list" role="group">
                {renderNodes(node.children, depth + 1)}
              </ul>
            )}
          </li>
        );
      }

      const isActive = normalizedActive === node.path;
      const isHighlighted =
        normalizedHighlight === node.path ||
        normalizedHighlight === node.file.filename;

      return (
        <li key={`file:${node.path}`} role="treeitem" aria-selected={isActive}>
          <button
            type="button"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData(
                "application/x-murphy-file",
                node.file.relative_path,
              );
              event.dataTransfer.setData("text/plain", node.path);
              event.dataTransfer.effectAllowed = "copy";
            }}
            className={`ft-row ft-file${isActive ? " is-active" : ""}${isHighlighted ? " is-highlighted" : ""}`}
            style={{ paddingLeft: `${26 + depth * 14}px` }}
            onClick={() => onSelectFile(node.file.relative_path)}
            title={`Click to preview · Drag into chat to attach (${node.path})`}
          >
            {depth > 0 && (
              <span className="ft-guides" aria-hidden="true">
                {Array.from({ length: depth }).map((_, i) => (
                  <i key={i} style={{ left: `${14 + i * 14}px` }} />
                ))}
              </span>
            )}
            <FileIcon extension={node.file.extension} />
            <span className="ft-name">{node.name}</span>
            <span className="ft-meta">{formatSize(node.file.size_bytes)}</span>
          </button>
        </li>
      );
    });

  return (
    <div className="ft-scroll" role="tree" aria-label="Repository file explorer">
      <ul className="ft-list">{renderNodes(tree, 0)}</ul>
    </div>
  );
}

export default FileTree;
