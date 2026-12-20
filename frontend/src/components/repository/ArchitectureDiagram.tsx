import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from "react";
import {
  Download,
  Loader2,
  Maximize2,
  MessageSquare,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { getArchitecture } from "../../services/api";
import type {
  ArchitectureDiagramResponse,
  DiagramEdge,
  DiagramGroup,
  DiagramNode,
} from "../../types";
import "./ArchitectureDiagram.css";

interface ArchitectureDiagramProps {
  sessionId: string;
  onAskAboutModule: (modulePath: string) => void;
}

interface PositionedNode {
  node: DiagramNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GroupBox {
  group: DiagramGroup;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ComputedLayout {
  width: number;
  height: number;
  groupBoxes: GroupBox[];
  nodes: PositionedNode[];
  nodeMap: Map<string, PositionedNode>;
}

const NODE_W = 204;
const NODE_H = 68;
const ACTOR_W = 170;
const ACTOR_H = 60;
const COL_GAP = 34;
const ROW_GAP = 32;
const GROUP_PAD_X = 24;
const GROUP_PAD_TOP = 38;
const GROUP_PAD_BOTTOM = 20;
const LAYER_GAP = 56;
const MAX_COLS = 4;
const CANVAS_PAD = 44;

function computeLayout(
  groups: DiagramGroup[],
  nodes: DiagramNode[],
): ComputedLayout {
  const byGroup = new Map<string, DiagramNode[]>();
  for (const node of nodes) {
    const bucket = byGroup.get(node.group) ?? [];
    bucket.push(node);
    byGroup.set(node.group, bucket);
  }

  // First pass: measure each group box
  const rawBoxes: Array<{
    group: DiagramGroup;
    items: DiagramNode[];
    cols: number;
    nodeW: number;
    nodeH: number;
    w: number;
    h: number;
  }> = [];

  let maxBoxW = 320;
  for (const group of groups) {
    const items = byGroup.get(group.id) ?? [];
    if (items.length === 0) continue;
    const isExternal = group.id === "EXTERNAL";
    const nodeW = isExternal ? ACTOR_W : NODE_W;
    const nodeH = isExternal ? ACTOR_H : NODE_H;
    const cols = Math.min(items.length, isExternal ? 5 : MAX_COLS);
    const rows = Math.ceil(items.length / cols);
    const w = GROUP_PAD_X * 2 + cols * nodeW + (cols - 1) * COL_GAP;
    const h = GROUP_PAD_TOP + GROUP_PAD_BOTTOM + rows * nodeH + (rows - 1) * ROW_GAP;
    if (w > maxBoxW) maxBoxW = w;
    rawBoxes.push({ group, items, cols, nodeW, nodeH, w, h });
  }

  const totalW = Math.max(960, maxBoxW + CANVAS_PAD * 2);
  let cursorY = CANVAS_PAD;

  const groupBoxes: GroupBox[] = [];
  const positionedNodes: PositionedNode[] = [];
  const nodeMap = new Map<string, PositionedNode>();

  for (const box of rawBoxes) {
    const gx = (totalW - box.w) / 2;
    groupBoxes.push({
      group: box.group,
      x: gx,
      y: cursorY,
      w: box.w,
      h: box.h,
    });

    box.items.forEach((node, idx) => {
      const row = Math.floor(idx / box.cols);
      const col = idx % box.cols;
      const itemsInRow = Math.min(box.cols, box.items.length - row * box.cols);
      const rowW = itemsInRow * box.nodeW + (itemsInRow - 1) * COL_GAP;
      const rowStartX = gx + (box.w - rowW) / 2;
      const nx = rowStartX + col * (box.nodeW + COL_GAP);
      const ny = cursorY + GROUP_PAD_TOP + row * (box.nodeH + ROW_GAP);
      const placed: PositionedNode = {
        node,
        x: nx,
        y: ny,
        w: box.nodeW,
        h: box.nodeH,
      };
      positionedNodes.push(placed);
      nodeMap.set(node.id, placed);
    });

    cursorY += box.h + LAYER_GAP;
  }

  const totalH = Math.max(460, cursorY - LAYER_GAP + CANVAS_PAD);
  return { width: totalW, height: totalH, groupBoxes, nodes: positionedNodes, nodeMap };
}

function buildEdgePath(
  src: PositionedNode,
  dst: PositionedNode,
  laneOffset: number,
): { d: string; labelX: number; labelY: number } {
  const sx = src.x + src.w / 2;
  const syBottom = src.y + src.h;
  const syTop = src.y;
  const dx = dst.x + dst.w / 2;
  const dyTop = dst.y;
  const dyBottom = dst.y + dst.h;

  // Same horizontal band → arc slightly above the nodes
  if (Math.abs(src.y - dst.y) < 12) {
    const lift = 18 + Math.abs(laneOffset) * 10;
    const midY = syTop - lift;
    const d = `M ${sx} ${syTop} L ${sx} ${midY} L ${dx} ${midY} L ${dx} ${dyTop}`;
    return { d, labelX: (sx + dx) / 2, labelY: midY };
  }

  const goingDown = dst.y > src.y;
  const startY = goingDown ? syBottom : syTop;
  const endY = goingDown ? dyTop : dyBottom;
  const midY = (startY + endY) / 2 + laneOffset * 9;
  const r = Math.min(10, Math.abs(endY - startY) / 4, Math.abs(dx - sx) / 2);

  if (Math.abs(dx - sx) < 4 || r < 2) {
    const d = `M ${sx} ${startY} L ${dx} ${endY}`;
    return { d, labelX: (sx + dx) / 2, labelY: (startY + endY) / 2 };
  }

  const dirX = dx > sx ? 1 : -1;
  const dirY1 = midY > startY ? 1 : -1;
  const dirY2 = endY > midY ? 1 : -1;

  const d = [
    `M ${sx} ${startY}`,
    `L ${sx} ${midY - dirY1 * r}`,
    `Q ${sx} ${midY} ${sx + dirX * r} ${midY}`,
    `L ${dx - dirX * r} ${midY}`,
    `Q ${dx} ${midY} ${dx} ${midY + dirY2 * r}`,
    `L ${dx} ${endY}`,
  ].join(" ");

  return { d, labelX: (sx + dx) / 2, labelY: midY };
}

function ArchitectureDiagram({
  sessionId,
  onAskAboutModule,
}: ArchitectureDiagramProps) {
  const [data, setData] = useState<ArchitectureDiagramResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeTests, setIncludeTests] = useState(false);
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.85);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragState = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;

    getArchitecture(sessionId, includeTests)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to build architecture diagram.",
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId, includeTests]);

  const visibleNodes = useMemo(() => {
    if (!data) return [];
    return data.nodes.filter((n) => !hiddenGroups.has(n.group));
  }, [data, hiddenGroups]);

  const visibleGroups = useMemo(() => {
    if (!data) return [];
    return data.groups.filter((g) => !hiddenGroups.has(g.id));
  }, [data, hiddenGroups]);

  const visibleNodeIds = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes],
  );

  const visibleEdges = useMemo(() => {
    if (!data) return [];
    return data.edges.filter(
      (e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target),
    );
  }, [data, visibleNodeIds]);

  const layout = useMemo(
    () => computeLayout(visibleGroups, visibleNodes),
    [visibleGroups, visibleNodes],
  );

  const activeFocusId = hoveredId ?? selectedId;

  const related = useMemo(() => {
    const incoming = new Set<string>();
    const outgoing = new Set<string>();
    const edgeIds = new Set<string>();
    if (!activeFocusId) {
      return { incoming, outgoing, edgeIds };
    }
    for (const edge of visibleEdges) {
      if (edge.target === activeFocusId) {
        incoming.add(edge.source);
        edgeIds.add(edge.id);
      }
      if (edge.source === activeFocusId) {
        outgoing.add(edge.target);
        edgeIds.add(edge.id);
      }
    }
    return { incoming, outgoing, edgeIds };
  }, [activeFocusId, visibleEdges]);

  const selectedNode = useMemo(
    () => (selectedId ? layout.nodeMap.get(selectedId)?.node ?? null : null),
    [selectedId, layout.nodeMap],
  );

  const selectedIncoming: DiagramEdge[] = useMemo(
    () =>
      selectedId ? visibleEdges.filter((e) => e.target === selectedId) : [],
    [selectedId, visibleEdges],
  );

  const selectedOutgoing: DiagramEdge[] = useMemo(
    () =>
      selectedId ? visibleEdges.filter((e) => e.source === selectedId) : [],
    [selectedId, visibleEdges],
  );

  const toggleGroup = (gid: string) => {
    setHiddenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(gid)) {
        next.delete(gid);
      } else {
        next.add(gid);
      }
      return next;
    });
  };

  const resetView = () => {
    setZoom(0.85);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.08 : -0.08;
    setZoom((prev) => Math.min(1.9, Math.max(0.35, Number((prev + delta).toFixed(2)))));
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest(".arch-node")) return;
    dragState.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState.current) return;
    setPan({
      x: dragState.current.originX + (event.clientX - dragState.current.startX),
      y: dragState.current.originY + (event.clientY - dragState.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const handleExportSvg = () => {
    if (!data) return;
    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const groupSvg = layout.groupBoxes
      .map((box) => {
        const tagW = Math.max(120, box.group.label.length * 7.6 + 18);
        const fill =
          box.group.id === "EXTERNAL"
            ? "rgba(23,26,22,0.06)"
            : "rgba(186,194,162,0.72)";
        const dash =
          box.group.id === "EXTERNAL" ? ' stroke-dasharray="5 4"' : "";
        return [
          `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="8" fill="${fill}" stroke="#171a16" stroke-width="1.5"${dash}/>`,
          `<rect x="${box.x + 12}" y="${box.y - 10}" width="${tagW}" height="20" rx="3" fill="#171a16"/>`,
          `<text x="${box.x + 21}" y="${box.y + 3.5}" fill="#e6eed0" font-size="10" font-weight="700" font-family="Courier New, monospace" letter-spacing="0.09em">${esc(box.group.label)}</text>`,
        ].join("");
      })
      .join("");

    const edgesSvg = visibleEdges
      .map((edge, idx) => {
        const src = layout.nodeMap.get(edge.source);
        const dst = layout.nodeMap.get(edge.target);
        if (!src || !dst) return "";
        const { d } = buildEdgePath(src, dst, (idx % 5) - 2);
        const dash = edge.style === "dashed" ? ' stroke-dasharray="5 4"' : "";
        return `<path d="${d}" fill="none" stroke="#171a16" stroke-width="1.3" stroke-opacity="0.72"${dash} marker-end="url(#exportArrow)"/>`;
      })
      .join("");

    const nodesSvg = layout.nodes
      .map((placed) => {
        const { node, x, y, w, h } = placed;
        const isActor = node.kind === "actor";
        const rx = isActor ? Math.min(w, h) / 2 : 5;
        const fill = isActor ? "#e1e8c9" : "#cdd5b4";
        const dash = isActor ? ' stroke-dasharray="5 4"' : "";
        const textX = isActor ? x + w / 2 : x + 12;
        const anchor = isActor ? ' text-anchor="middle"' : "";
        return [
          `<rect x="${x - 3}" y="${y + 3}" width="${w}" height="${h}" rx="${rx}" fill="rgba(23,26,22,0.18)"/>`,
          `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="#171a16" stroke-width="1.5"${dash}/>`,
          `<text x="${textX}" y="${y + 28}"${anchor} fill="#171a16" font-size="12" font-weight="800" font-family="Helvetica Neue, Arial, sans-serif">${esc(node.label)}</text>`,
          `<text x="${textX}" y="${y + 46}"${anchor} fill="#393f34" font-size="10" font-weight="600" font-family="Courier New, monospace">${esc(node.file)}</text>`,
        ].join("");
      })
      .join("");

    const standalone = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}">`,
      `<defs><marker id="exportArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#171a16"/></marker></defs>`,
      `<rect width="${layout.width}" height="${layout.height}" fill="#949d7d"/>`,
      groupSvg,
      edgesSvg,
      nodesSvg,
      `</svg>`,
    ].join("");

    const blob = new Blob([standalone], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${data.repository_name}-architecture.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="arch-state">
        <Loader2 size={16} className="loading-icon" aria-hidden="true" />
        <span>ANALYZING REPOSITORY ARCHITECTURE...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="arch-state arch-state-error">
        <span>{error ?? "Could not generate architecture diagram."}</span>
      </div>
    );
  }

  return (
    <div className="arch-root">
      {/* Toolbar */}
      <div className="arch-toolbar">
        <div className="arch-group-filters">
          {data.groups.map((group) => {
            const hidden = hiddenGroups.has(group.id);
            return (
              <button
                key={group.id}
                type="button"
                className={`arch-filter-chip${hidden ? " is-hidden" : ""}`}
                onClick={() => toggleGroup(group.id)}
                title={group.description}
              >
                {group.label}
              </button>
            );
          })}
          <label className="arch-tests-toggle">
            <input
              type="checkbox"
              checked={includeTests}
              onChange={(event) => {
                setLoading(true);
                setIncludeTests(event.target.checked);
              }}
            />
            TESTS
          </label>
        </div>

        <div className="arch-view-controls">
          <span className="arch-stats">
            {visibleNodes.length} NODES · {visibleEdges.length} LINKS
            {data.truncated ? " · TOP RANKED" : ""}
          </span>
          <button
            type="button"
            className="arch-ctrl-btn"
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
          >
            <Minus size={12} aria-hidden="true" />
          </button>
          <span className="arch-zoom-label">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="arch-ctrl-btn"
            onClick={() => setZoom((z) => Math.min(1.9, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
          >
            <Plus size={12} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="arch-ctrl-btn"
            onClick={resetView}
            title="Reset zoom and pan"
          >
            <Maximize2 size={12} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="arch-ctrl-btn arch-export-btn"
            onClick={handleExportSvg}
          >
            <Download size={12} aria-hidden="true" />
            SVG
          </button>
        </div>
      </div>

      {/* Main interactive canvas + optional inspector drawer */}
      <div className="arch-body">
        <div
          className="arch-canvas"
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedId(null);
            }
          }}
        >
          <div
            className="arch-stage"
            style={{
              width: layout.width,
              height: layout.height,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            {/* Vector layers, edges & labels */}
            <svg
              className="arch-svg"
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              width={layout.width}
              height={layout.height}
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <marker
                  id="murphyArrow"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#171a16" />
                </marker>
                <marker
                  id="murphyArrowOut"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#e8561e" />
                </marker>
                <marker
                  id="murphyArrowIn"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#638f10" />
                </marker>
              </defs>

              {/* Group containers */}
              {layout.groupBoxes.map((box) => (
                <g key={box.group.id}>
                  <rect
                    x={box.x}
                    y={box.y}
                    width={box.w}
                    height={box.h}
                    rx={8}
                    fill={
                      box.group.id === "EXTERNAL"
                        ? "rgba(23, 26, 22, 0.06)"
                        : "rgba(186, 194, 162, 0.54)"
                    }
                    stroke="#171a16"
                    strokeWidth={1.5}
                    strokeDasharray={box.group.id === "EXTERNAL" ? "5 4" : undefined}
                  />
                  <rect
                    x={box.x + 12}
                    y={box.y - 10}
                    width={Math.max(120, box.group.label.length * 7.6 + 18)}
                    height={20}
                    rx={3}
                    fill="#171a16"
                  />
                  <text
                    x={box.x + 21}
                    y={box.y + 3.5}
                    fill="#e6eed0"
                    fontSize={10}
                    fontWeight={700}
                    fontFamily="Courier New, monospace"
                    letterSpacing="0.09em"
                  >
                    {box.group.label}
                  </text>
                </g>
              ))}

              {/* Orthogonal directed edges */}
              {visibleEdges.map((edge, idx) => {
                const src = layout.nodeMap.get(edge.source);
                const dst = layout.nodeMap.get(edge.target);
                if (!src || !dst) return null;

                const laneOffset = (idx % 5) - 2;
                const { d, labelX, labelY } = buildEdgePath(src, dst, laneOffset);

                const isHighlighted =
                  activeFocusId !== null && related.edgeIds.has(edge.id);
                const isOutgoing =
                  activeFocusId !== null && edge.source === activeFocusId;
                const isIncoming =
                  activeFocusId !== null && edge.target === activeFocusId;
                const isDimmed = activeFocusId !== null && !isHighlighted;

                const stroke = isOutgoing
                  ? "#e8561e"
                  : isIncoming
                    ? "#638f10"
                    : "#171a16";
                const marker = isOutgoing
                  ? "url(#murphyArrowOut)"
                  : isIncoming
                    ? "url(#murphyArrowIn)"
                    : "url(#murphyArrow)";

                return (
                  <g
                    key={edge.id}
                    opacity={isDimmed ? 0.16 : isHighlighted ? 1 : 0.62}
                  >
                    <path
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isHighlighted ? 2.2 : 1.3}
                      strokeDasharray={edge.style === "dashed" ? "5 4" : undefined}
                      markerEnd={marker}
                    />
                    {isHighlighted && (
                      <g>
                        <rect
                          x={labelX - edge.label.length * 3.1 - 6}
                          y={labelY - 8}
                          width={edge.label.length * 6.2 + 12}
                          height={16}
                          rx={3}
                          fill={isOutgoing ? "#e8561e" : "#a6d62a"}
                          stroke="#171a16"
                          strokeWidth={1}
                        />
                        <text
                          x={labelX}
                          y={labelY + 3.2}
                          textAnchor="middle"
                          fontSize={9}
                          fontWeight={700}
                          fontFamily="Courier New, monospace"
                          fill={isOutgoing ? "#fff6f1" : "#171a16"}
                        >
                          {edge.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Interactive HTML node cards */}
            {layout.nodes.map((placed) => {
              const { node } = placed;
              const isSelected = selectedId === node.id;
              const isIncoming = related.incoming.has(node.id);
              const isOutgoing = related.outgoing.has(node.id);
              const isDimmed =
                activeFocusId !== null &&
                activeFocusId !== node.id &&
                !isIncoming &&
                !isOutgoing;

              const nodeClass = [
                "arch-node",
                node.kind === "actor" ? "is-actor" : "",
                isSelected ? "is-selected" : "",
                isIncoming ? "is-incoming" : "",
                isOutgoing ? "is-outgoing" : "",
                isDimmed ? "is-dimmed" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <button
                  key={node.id}
                  type="button"
                  className={nodeClass}
                  style={{
                    left: placed.x,
                    top: placed.y,
                    width: placed.w,
                    height: placed.h,
                  }}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedId((prev) => (prev === node.id ? null : node.id));
                  }}
                >
                  <span className="arch-node-title">{node.label}</span>
                  <span className="arch-node-file">{node.file}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected node inspector */}
        {selectedNode && (
          <aside className="arch-inspector" aria-label="Module inspector">
            <div className="arch-inspector-head">
              <span>&gt; MODULE_INSPECTOR</span>
              <button
                type="button"
                className="arch-inspector-close"
                onClick={() => setSelectedId(null)}
                aria-label="Close inspector"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>

            <div className="arch-inspector-body">
              <h2 className="arch-inspector-title">{selectedNode.label}</h2>
              <p className="arch-inspector-path">{selectedNode.path}</p>
              <div className="arch-inspector-badges">
                <span>{selectedNode.language}</span>
                {selectedNode.line_count > 0 && (
                  <span>{selectedNode.line_count} LOC</span>
                )}
                <span>{selectedNode.group}</span>
              </div>
              <p className="arch-inspector-summary">{selectedNode.summary}</p>

              {selectedNode.classes.length > 0 && (
                <div className="arch-inspector-section">
                  <strong>CLASSES</strong>
                  <div className="arch-inspector-chips">
                    {selectedNode.classes.map((cls) => (
                      <span key={cls}>{cls}</span>
                    ))}
                  </div>
                </div>
              )}

              {selectedNode.functions.length > 0 && (
                <div className="arch-inspector-section">
                  <strong>FUNCTIONS</strong>
                  <div className="arch-inspector-chips">
                    {selectedNode.functions.map((fn) => (
                      <span key={fn}>{fn}()</span>
                    ))}
                  </div>
                </div>
              )}

              {selectedIncoming.length > 0 && (
                <div className="arch-inspector-section">
                  <strong>USED BY ({selectedIncoming.length})</strong>
                  <div className="arch-inspector-links">
                    {selectedIncoming.map((edge) => {
                      const src = layout.nodeMap.get(edge.source)?.node;
                      if (!src) return null;
                      return (
                        <button
                          key={edge.id}
                          type="button"
                          onClick={() => setSelectedId(src.id)}
                        >
                          {src.label} <span>{src.file}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedOutgoing.length > 0 && (
                <div className="arch-inspector-section">
                  <strong>DEPENDS ON ({selectedOutgoing.length})</strong>
                  <div className="arch-inspector-links">
                    {selectedOutgoing.map((edge) => {
                      const dst = layout.nodeMap.get(edge.target)?.node;
                      if (!dst) return null;
                      return (
                        <button
                          key={edge.id}
                          type="button"
                          onClick={() => setSelectedId(dst.id)}
                        >
                          {dst.label} <span>{dst.file}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedNode.kind === "module" && (
                <button
                  type="button"
                  className="arch-ask-btn"
                  onClick={() => onAskAboutModule(selectedNode.path)}
                >
                  <MessageSquare size={13} aria-hidden="true" />
                  ASK MURPHY ABOUT MODULE
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Color legend */}
      <div className="arch-legend">
        <span>
          <i className="leg-in" /> CALLER (UPSTREAM)
        </span>
        <span>
          <i className="leg-out" /> DEPENDENCY (DOWNSTREAM)
        </span>
        <span>HOVER OR CLICK ANY NODE TO TRACE FLOW · DRAG TO PAN · SCROLL TO ZOOM</span>
      </div>
    </div>
  );
}

export default ArchitectureDiagram;
