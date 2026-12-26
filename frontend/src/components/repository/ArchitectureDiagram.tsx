import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Download,
  Image as ImageIcon,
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

interface PlacedNode {
  node: DiagramNode;
  x: number;
  y: number;
  w: number;
  h: number;
  subRow: number;
}

interface PlacedCluster {
  group: DiagramGroup;
  x: number;
  y: number;
  w: number;
  h: number;
  rows: number;
  nodes: PlacedNode[];
}

interface LayoutResult {
  width: number;
  height: number;
  clusters: PlacedCluster[];
  nodeMap: Map<string, PlacedNode>;
}

// MURPHY hardware-palette tinted cluster fills (subtle distinct domain zones)
const CLUSTER_COLORS: Record<string, string> = {
  EXTERNAL: "rgba(23, 26, 22, 0.05)",
  API_SESSIONS: "rgba(182, 198, 174, 0.62)",
  PARSING_INDEXING: "rgba(166, 214, 42, 0.2)",
  REPO_INTAKE: "rgba(216, 200, 152, 0.44)",
  RETRIEVAL_RAG: "rgba(232, 134, 92, 0.22)",
  CONFIG_MODELS: "rgba(176, 184, 158, 0.58)",
  RUNTIME: "rgba(23, 26, 22, 0.06)",
  FRONTEND_UI: "rgba(168, 192, 150, 0.48)",
  OTHER: "rgba(186, 194, 162, 0.48)",
  EXAMPLES: "rgba(166, 214, 42, 0.14)",
  TESTS: "rgba(23, 26, 22, 0.08)",
};

const NODE_W = 166;
const NODE_H = 66;
const ACTOR_W = 158;
const ACTOR_H = 54;
const SUB_COL_GAP = 22;
const SUB_ROW_GAP = 42;
const CLUSTER_PAD_X = 24;
const CLUSTER_PAD_TOP = 38;
const CLUSTER_PAD_BOTTOM = 22;
const CLUSTER_GAP_X = 64;
const CLUSTER_GAP_Y = 74;
const CANVAS_PAD = 72;
const MAX_SUB_COLS = 5;

/**
 * Compute internal topological sub-rows inside a single cluster using
 * longest-path depth from intra-cluster root nodes (nodes with 0 internal callers).
 */
function measureCluster(
  group: DiagramGroup,
  items: DiagramNode[],
  edges: DiagramEdge[],
): { group: DiagramGroup; w: number; h: number; localNodes: PlacedNode[]; rows: number } {
  const idSet = new Set(items.map((n) => n.id));
  const internalEdges = edges.filter(
    (e) => idSet.has(e.source) && idSet.has(e.target) && e.source !== e.target,
  );

  // Build in-degree & adjacency for topological depth
  const inAdj = new Map<string, string[]>();
  const outAdj = new Map<string, string[]>();
  for (const n of items) {
    inAdj.set(n.id, []);
    outAdj.set(n.id, []);
  }
  for (const e of internalEdges) {
    outAdj.get(e.source)?.push(e.target);
    inAdj.get(e.target)?.push(e.source);
  }

  // Compute depth safely (guard against cycles with visit limit)
  const depth = new Map<string, number>();
  for (const n of items) depth.set(n.id, 0);
  for (let pass = 0; pass < items.length; pass++) {
    let changed = false;
    for (const e of internalEdges) {
      const nextDepth = (depth.get(e.source) ?? 0) + 1;
      if (nextDepth <= items.length - 1 && nextDepth > (depth.get(e.target) ?? 0)) {
        depth.set(e.target, nextDepth);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Group into sub-rows (wrapping rows wider than MAX_SUB_COLS)
  const buckets = new Map<number, DiagramNode[]>();
  for (const n of items) {
    const d = depth.get(n.id) ?? 0;
    const list = buckets.get(d) ?? [];
    list.push(n);
    buckets.set(d, list);
  }

  const orderedRows: DiagramNode[][] = [];
  for (const key of [...buckets.keys()].sort((a, b) => a - b)) {
    const rowItems = buckets.get(key) ?? [];
    rowItems.sort((a, b) => a.label.localeCompare(b.label));
    for (let i = 0; i < rowItems.length; i += MAX_SUB_COLS) {
      orderedRows.push(rowItems.slice(i, i + MAX_SUB_COLS));
    }
  }

  const isActorLayer = group.id === "EXTERNAL" || group.id === "RUNTIME";
  const nw = isActorLayer ? ACTOR_W : NODE_W;
  const nh = isActorLayer ? ACTOR_H : NODE_H;
  const maxCols = orderedRows.reduce((m, r) => Math.max(m, r.length), 1);

  const w =
    CLUSTER_PAD_X * 2 + maxCols * nw + Math.max(0, maxCols - 1) * SUB_COL_GAP;
  const h =
    CLUSTER_PAD_TOP +
    CLUSTER_PAD_BOTTOM +
    orderedRows.length * nh +
    Math.max(0, orderedRows.length - 1) * SUB_ROW_GAP;

  const localNodes: PlacedNode[] = [];
  orderedRows.forEach((row, rIdx) => {
    const rowW = row.length * nw + Math.max(0, row.length - 1) * SUB_COL_GAP;
    const startX = (w - rowW) / 2;
    const ny = CLUSTER_PAD_TOP + rIdx * (nh + SUB_ROW_GAP);
    row.forEach((node, cIdx) => {
      localNodes.push({
        node,
        x: startX + cIdx * (nw + SUB_COL_GAP),
        y: ny,
        w: nw,
        h: nh,
        subRow: rIdx,
      });
    });
  });

  return { group, w, h, localNodes, rows: orderedRows.length };
}

/**
 * Staggered 2D domain grid layout inspired by clean architectural blueprints:
 *  - Row 0: EXTERNAL (actors centered above API_SESSIONS)
 *  - Row 1: API_SESSIONS (right-aligned or centered)
 *  - Row 2: PARSING_INDEXING (left)  +  REPO_INTAKE (right)
 *  - Row 3: RETRIEVAL_RAG (left)     +  FRONTEND_UI / OTHER (right)
 *  - Row 4: RUNTIME (left)           +  CONFIG_MODELS (center/right)
 *  - Row 5: TESTS (optional bottom strip)
 */
function compute2DLayout(
  groups: DiagramGroup[],
  nodes: DiagramNode[],
  edges: DiagramEdge[],
): LayoutResult {
  const byGroup = new Map<string, DiagramNode[]>();
  for (const g of groups) {
    const items = nodes.filter((n) => n.group === g.id);
    if (items.length > 0) byGroup.set(g.id, items);
  }

  const measured = new Map<
    string,
    ReturnType<typeof measureCluster>
  >();
  for (const g of groups) {
    const items = byGroup.get(g.id);
    if (!items) continue;
    measured.set(g.id, measureCluster(g, items, edges));
  }

  // Define staggered story rows
  const rowDefs: string[][] = [
    ["EXTERNAL"],
    ["API_SESSIONS"],
    ["PARSING_INDEXING", "REPO_INTAKE"],
    ["RETRIEVAL_RAG", "FRONTEND_UI", "OTHER"],
    ["RUNTIME", "CONFIG_MODELS"],
    ["EXAMPLES", "TESTS"],
  ];

  // Include any unexpected group IDs gracefully
  const placedSet = new Set(rowDefs.flat());
  const extras = groups.map((g) => g.id).filter((id) => !placedSet.has(id) && measured.has(id));
  if (extras.length > 0) rowDefs.push(extras);

  const activeRows = rowDefs
    .map((ids) => ids.filter((id) => measured.has(id)))
    .filter((ids) => ids.length > 0);

  let maxRowW = 680;
  for (const row of activeRows) {
    const rw =
      row.reduce((s, id) => s + (measured.get(id)?.w ?? 0), 0) +
      Math.max(0, row.length - 1) * CLUSTER_GAP_X;
    if (rw > maxRowW) maxRowW = rw;
  }

  const totalW = maxRowW + CANVAS_PAD * 2;
  let cursorY = CANVAS_PAD;

  const clusters: PlacedCluster[] = [];
  const nodeMap = new Map<string, PlacedNode>();

  for (const row of activeRows) {
    const rowW =
      row.reduce((s, id) => s + (measured.get(id)?.w ?? 0), 0) +
      Math.max(0, row.length - 1) * CLUSTER_GAP_X;

    // Slight right alignment for API_SESSIONS when multi-cluster rows exist below
    let cursorX =
      row.length === 1 && row[0] === "EXTERNAL" && measured.has("API_SESSIONS")
        ? (totalW - (measured.get("API_SESSIONS")?.w ?? rowW)) / 2 +
          ((measured.get("API_SESSIONS")?.w ?? rowW) - rowW) / 2
        : (totalW - rowW) / 2;

    if (row.length === 1 && row[0] === "API_SESSIONS") {
      cursorX = Math.max(CANVAS_PAD, totalW - CANVAS_PAD - rowW);
    }
    if (row.length === 1 && row[0] === "EXTERNAL") {
      const apiCluster = clusters.find((c) => c.group.id === "API_SESSIONS");
      const apiW = measured.get("API_SESSIONS")?.w;
      if (apiW) {
        cursorX = Math.max(CANVAS_PAD, totalW - CANVAS_PAD - apiW + (apiW - rowW) / 2);
      } else if (apiCluster) {
        cursorX = apiCluster.x + (apiCluster.w - rowW) / 2;
      }
    }

    const rowH = row.reduce((m, id) => Math.max(m, measured.get(id)?.h ?? 0), 0);

    for (const id of row) {
      const m = measured.get(id);
      if (!m) continue;
      const offsetY = rowH > m.h && id === "RUNTIME" ? rowH - m.h : 0;
      const cx = cursorX;
      const cy = cursorY + offsetY;
      const placedNodes = m.localNodes.map((ln) => {
        const abs: PlacedNode = {
          ...ln,
          x: cx + ln.x,
          y: cy + ln.y,
        };
        nodeMap.set(abs.node.id, abs);
        return abs;
      });
      clusters.push({
        group: m.group,
        x: cx,
        y: cy,
        w: m.w,
        h: m.h,
        rows: m.rows,
        nodes: placedNodes,
      });
      cursorX += m.w + CLUSTER_GAP_X;
    }

    cursorY += rowH + CLUSTER_GAP_Y;
  }

  const totalH = Math.max(540, cursorY - CLUSTER_GAP_Y + CANVAS_PAD);
  return { width: totalW, height: totalH, clusters, nodeMap };
}

interface RoutedEdge {
  edge: DiagramEdge;
  d: string;
  labelX: number;
  labelY: number;
}

/**
 * Clean orthogonal elbow router with evenly distributed port anchors
 * so multiple arrows leaving or entering a single node NEVER stack.
 */
function routeCleanEdges(
  edges: DiagramEdge[],
  layout: LayoutResult,
): RoutedEdge[] {
  const outByNode = new Map<string, DiagramEdge[]>();
  const inByNode = new Map<string, DiagramEdge[]>();

  for (const e of edges) {
    if (!layout.nodeMap.has(e.source) || !layout.nodeMap.has(e.target)) continue;
    const outs = outByNode.get(e.source) ?? [];
    outs.push(e);
    outByNode.set(e.source, outs);
    const ins = inByNode.get(e.target) ?? [];
    ins.push(e);
    inByNode.set(e.target, ins);
  }

  // Sort outgoing/incoming edges by target/source X to minimize crossings!
  for (const list of outByNode.values()) {
    list.sort((a, b) => {
      const pa = layout.nodeMap.get(a.target);
      const pb = layout.nodeMap.get(b.target);
      return (pa?.x ?? 0) - (pb?.x ?? 0);
    });
  }
  for (const list of inByNode.values()) {
    list.sort((a, b) => {
      const pa = layout.nodeMap.get(a.source);
      const pb = layout.nodeMap.get(b.source);
      return (pa?.x ?? 0) - (pb?.x ?? 0);
    });
  }

  const portOffset = (list: DiagramEdge[] | undefined, edge: DiagramEdge, width: number) => {
    if (!list || list.length <= 1) return 0;
    const idx = list.indexOf(edge);
    const usable = Math.min(width - 28, list.length * 16);
    return (idx / (list.length - 1) - 0.5) * usable;
  };

  return edges.map((edge, globalIdx) => {
    const src = layout.nodeMap.get(edge.source);
    const dst = layout.nodeMap.get(edge.target);
    if (!src || !dst) return null;

    const sx = src.x + src.w / 2 + portOffset(outByNode.get(edge.source), edge, src.w);
    const dx = dst.x + dst.w / 2 + portOffset(inByNode.get(edge.target), edge, dst.w);

    const sameRow = Math.abs(src.y - dst.y) < 10;
    const goingDown = dst.y > src.y;

    if (sameRow) {
      const sy = src.y;
      const dy = dst.y;
      const lift = 18 + (globalIdx % 2) * 8;
      const midY = sy - lift;
      const d = `M ${sx} ${sy} L ${sx} ${midY} L ${dx} ${midY} L ${dx} ${dy}`;
      return { edge, d, labelX: (sx + dx) / 2, labelY: midY };
    }

    const sy = goingDown ? src.y + src.h : src.y;
    const dy = goingDown ? dst.y : dst.y + dst.h;
    const sameCluster = src.node.group === dst.node.group;

    // Fan-out inside a cluster uses a tight clean bus just below parent
    const gap = Math.abs(dy - sy);
    let midY: number;
    if (sameCluster) {
      midY = goingDown ? sy + Math.min(20, gap * 0.48) : sy - Math.min(20, gap * 0.48);
    } else {
      const jitter = ((globalIdx % 5) - 2) * 7;
      midY = sy + (dy - sy) * 0.5 + jitter;
    }

    const r = Math.min(8, Math.abs(dx - sx) / 2, Math.abs(midY - sy) / 2, Math.abs(dy - midY) / 2);
    if (Math.abs(dx - sx) < 4 || r < 2) {
      const d = `M ${sx} ${sy} L ${dx} ${dy}`;
      return { edge, d, labelX: (sx + dx) / 2, labelY: (sy + dy) / 2 };
    }

    const dirX = dx > sx ? 1 : -1;
    const dirY1 = midY > sy ? 1 : -1;
    const dirY2 = dy > midY ? 1 : -1;
    const d = [
      `M ${sx} ${sy}`,
      `L ${sx} ${midY - dirY1 * r}`,
      `Q ${sx} ${midY} ${sx + dirX * r} ${midY}`,
      `L ${dx - dirX * r} ${midY}`,
      `Q ${dx} ${midY} ${dx} ${midY + dirY2 * r}`,
      `L ${dx} ${dy}`,
    ].join(" ");

    return {
      edge,
      d,
      labelX: (sx + dx) / 2,
      labelY: midY,
    };
  }).filter((item): item is RoutedEdge => item !== null);
}

function buildStandaloneSvg(
  layout: LayoutResult,
  routed: RoutedEdge[],
  showLabels: boolean,
): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const clusterSvg = layout.clusters
    .map((c) => {
      const isActor = c.group.id === "EXTERNAL" || c.group.id === "RUNTIME";
      if (isActor) return "";
      const fill = CLUSTER_COLORS[c.group.id] ?? "rgba(186,194,162,0.5)";
      const tagW = Math.max(118, c.group.label.length * 7.8 + 20);
      return [
        `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="12" fill="${fill}" stroke="#171a16" stroke-width="1.4"/>`,
        `<rect x="${c.x + 12}" y="${c.y - 10}" width="${tagW}" height="20" rx="3" fill="#171a16"/>`,
        `<text x="${c.x + 22}" y="${c.y + 3.5}" fill="#e6eed0" font-size="9.5" font-weight="700" font-family="Courier New, monospace" letter-spacing="0.09em">${esc(c.group.label)}</text>`,
      ].join("");
    })
    .join("");

  const edgesSvg = routed
    .map(({ edge, d, labelX, labelY }) => {
      const dash = edge.style === "dashed" ? ' stroke-dasharray="5 4"' : "";
      const labelEl = showLabels
        ? `<rect x="${labelX - edge.label.length * 2.9 - 5}" y="${labelY - 7}" width="${edge.label.length * 5.8 + 10}" height="14" rx="3" fill="#949d7d" fill-opacity="0.92"/><text x="${labelX}" y="${labelY + 3}" text-anchor="middle" fill="#2a3026" font-size="8.5" font-weight="700" font-family="Courier New, monospace">${esc(edge.label)}</text>`
        : "";
      return `<path d="${d}" fill="none" stroke="#171a16" stroke-width="1.35" stroke-opacity="0.62"${dash} marker-end="url(#exportArrow)"/>${labelEl}`;
    })
    .join("");

  const nodesSvg = [...layout.nodeMap.values()]
    .map(({ node, x, y, w, h }) => {
      const isActor = node.kind === "actor";
      const rx = isActor ? h / 2 : 7;
      const fill = isActor ? "#dfe6c7" : "#cdd5b4";
      const textX = isActor ? x + w / 2 : x + 12;
      const anchor = isActor ? ' text-anchor="middle"' : "";
      const fileY = isActor ? y + 36 : y + 46;
      const labelY = isActor ? y + 22 : y + 28;
      return [
        `<rect x="${x - 3}" y="${y + 3}" width="${w}" height="${h}" rx="${rx}" fill="rgba(23,26,22,0.18)"/>`,
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="#171a16" stroke-width="1.5"/>`,
        `<text x="${textX}" y="${labelY}"${anchor} fill="#171a16" font-size="11.5" font-weight="800" font-family="Helvetica Neue, Arial, sans-serif">${esc(node.label)}</text>`,
        `<text x="${textX}" y="${fileY}"${anchor} fill="#393f34" font-size="9.5" font-weight="600" font-family="Courier New, monospace">${esc(node.file)}</text>`,
      ].join("");
    })
    .join("");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}">`,
    `<defs><marker id="exportArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#171a16"/></marker></defs>`,
    `<rect width="${layout.width}" height="${layout.height}" fill="#949d7d"/>`,
    clusterSvg,
    edgesSvg,
    nodesSvg,
    `<text x="${layout.width - 18}" y="${layout.height - 14}" text-anchor="end" fill="#2a3026" font-size="10" font-weight="700" font-family="Courier New, monospace">MURPHY ARCHITECTURE FLOW</text>`,
    `</svg>`,
  ].join("");
}

function ArchitectureDiagram({
  sessionId,
  onAskAboutModule,
}: ArchitectureDiagramProps) {
  const [data, setData] = useState<ArchitectureDiagramResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeTests, setIncludeTests] = useState(false);
  const [showFrontend, setShowFrontend] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [blastHops, setBlastHops] = useState<1 | 2>(1);
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.82);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef({ zoom: 0.82, pan: { x: 0, y: 0 } });
  const dragState = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchState = useRef<{
    dist: number;
    midX: number;
    midY: number;
    zoom: number;
    panX: number;
    panY: number;
  } | null>(null);

  useEffect(() => {
    viewRef.current = { zoom, pan };
  }, [zoom, pan]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;

    getArchitecture(sessionId, includeTests)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        // Auto-show frontend if repository is frontend-only
        const hasBackend = res.nodes.some(
          (n) => n.group !== "FRONTEND_UI" && n.kind === "module",
        );
        if (!hasBackend) setShowFrontend(true);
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

  const hasFrontendGroup = useMemo(
    () => Boolean(data?.groups.some((g) => g.id === "FRONTEND_UI")),
    [data],
  );

  const visibleNodes = useMemo(() => {
    if (!data) return [];
    return data.nodes.filter((n) => {
      if (hiddenGroups.has(n.group)) return false;
      if (!showFrontend && n.group === "FRONTEND_UI") return false;
      return true;
    });
  }, [data, hiddenGroups, showFrontend]);

  const visibleGroups = useMemo(() => {
    if (!data) return [];
    return data.groups.filter((g) => {
      if (hiddenGroups.has(g.id)) return false;
      if (!showFrontend && g.id === "FRONTEND_UI") return false;
      return true;
    });
  }, [data, hiddenGroups, showFrontend]);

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
    () => compute2DLayout(visibleGroups, visibleNodes, visibleEdges),
    [visibleGroups, visibleNodes, visibleEdges],
  );

  const routedEdges = useMemo(
    () => routeCleanEdges(visibleEdges, layout),
    [visibleEdges, layout],
  );

  const activeFocusId = hoveredId ?? selectedId;

  const related = useMemo(() => {
    const incoming = new Set<string>();
    const outgoing = new Set<string>();
    const incomingEdgeIds = new Set<string>();
    const outgoingEdgeIds = new Set<string>();
    if (!activeFocusId) {
      return { incoming, outgoing, edgeIds: new Set<string>(), incomingEdgeIds, outgoingEdgeIds };
    }

    // BFS upstream (callers / blast radius) up to blastHops
    let upFrontier = new Set<string>([activeFocusId]);
    for (let hop = 0; hop < blastHops; hop++) {
      const next = new Set<string>();
      for (const edge of visibleEdges) {
        if (upFrontier.has(edge.target) && edge.source !== activeFocusId) {
          incomingEdgeIds.add(edge.id);
          if (!incoming.has(edge.source)) {
            incoming.add(edge.source);
            next.add(edge.source);
          }
        }
      }
      if (next.size === 0) break;
      upFrontier = next;
    }

    // BFS downstream (dependencies) up to blastHops
    let downFrontier = new Set<string>([activeFocusId]);
    for (let hop = 0; hop < blastHops; hop++) {
      const next = new Set<string>();
      for (const edge of visibleEdges) {
        if (downFrontier.has(edge.source) && edge.target !== activeFocusId) {
          outgoingEdgeIds.add(edge.id);
          if (!outgoing.has(edge.target)) {
            outgoing.add(edge.target);
            next.add(edge.target);
          }
        }
      }
      if (next.size === 0) break;
      downFrontier = next;
    }

    const edgeIds = new Set<string>([...incomingEdgeIds, ...outgoingEdgeIds]);
    return { incoming, outgoing, edgeIds, incomingEdgeIds, outgoingEdgeIds };
  }, [activeFocusId, visibleEdges, blastHops]);

  const selectedNode = useMemo(
    () => (selectedId ? layout.nodeMap.get(selectedId)?.node ?? null : null),
    [selectedId, layout.nodeMap],
  );

  const selectedIncoming = useMemo(
    () => (selectedId ? visibleEdges.filter((e) => e.target === selectedId) : []),
    [selectedId, visibleEdges],
  );

  const selectedOutgoing = useMemo(
    () => (selectedId ? visibleEdges.filter((e) => e.source === selectedId) : []),
    [selectedId, visibleEdges],
  );

  const toggleGroup = (gid: string) => {
    setHiddenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(gid)) next.delete(gid);
      else next.add(gid);
      return next;
    });
  };

  const resetView = () => {
    setZoom(0.82);
    setPan({ x: 0, y: 0 });
  };

  /**
   * Native non-passive wheel + touch pinch listeners:
   *  - Regular wheel / two-finger scroll -> pans diagram (X & Y) WITHOUT zooming.
   *  - Trackpad pinch (ctrlKey/metaKey wheel) -> zooms around cursor like Photos.
   *  - Touchscreen two-finger pinch -> zooms around midpoint & pans simultaneously.
   */
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const clampZoom = (z: number) => Math.min(2.5, Math.max(0.3, z));

    const applyZoomAt = (
      nextZoomRaw: number,
      clientX: number,
      clientY: number,
      baseZoom: number,
      basePanX: number,
      basePanY: number,
    ) => {
      const nextZoom = clampZoom(nextZoomRaw);
      const rect = el.getBoundingClientRect();
      const rx = clientX - (rect.left + rect.width / 2);
      const ry = clientY - rect.top;
      const ratio = nextZoom / baseZoom;
      const nextPan = {
        x: rx - (rx - basePanX) * ratio,
        y: ry - (ry - basePanY) * ratio,
      };
      viewRef.current = { zoom: nextZoom, pan: nextPan };
      setZoom(nextZoom);
      setPan(nextPan);
    };

    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      const modeScale =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 800 : 1;
      const dx = event.deltaX * modeScale;
      const dy = event.deltaY * modeScale;

      if (event.ctrlKey || event.metaKey) {
        // Trackpad pinch-to-zoom (or Ctrl + wheel) centered at pointer
        const { zoom: curZoom, pan: curPan } = viewRef.current;
        const factor = Math.exp(-dy * 0.008);
        applyZoomAt(
          curZoom * factor,
          event.clientX,
          event.clientY,
          curZoom,
          curPan.x,
          curPan.y,
        );
        return;
      }

      // Normal scroll / two-finger swipe pans cleanly without changing zoom
      const nextPan = {
        x: viewRef.current.pan.x - dx,
        y: viewRef.current.pan.y - dy,
      };
      viewRef.current = { zoom: viewRef.current.zoom, pan: nextPan };
      setPan(nextPan);
    };

    const getTouchMetrics = (touches: TouchList) => {
      const t1 = touches[0];
      const t2 = touches[1];
      const dx = t2.clientX - t1.clientX;
      const dy = t2.clientY - t1.clientY;
      return {
        dist: Math.hypot(dx, dy),
        midX: (t1.clientX + t2.clientX) / 2,
        midY: (t1.clientY + t2.clientY) / 2,
      };
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        event.preventDefault();
        const { dist, midX, midY } = getTouchMetrics(event.touches);
        pinchState.current = {
          dist: Math.max(1, dist),
          midX,
          midY,
          zoom: viewRef.current.zoom,
          panX: viewRef.current.pan.x,
          panY: viewRef.current.pan.y,
        };
        dragState.current = null;
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 2 && pinchState.current) {
        event.preventDefault();
        const start = pinchState.current;
        const { dist, midX, midY } = getTouchMetrics(event.touches);
        const nextZoom = clampZoom(start.zoom * (dist / start.dist));
        const rect = el.getBoundingClientRect();
        const startRx = start.midX - (rect.left + rect.width / 2);
        const startRy = start.midY - rect.top;
        const curRx = midX - (rect.left + rect.width / 2);
        const curRy = midY - rect.top;
        const ratio = nextZoom / start.zoom;
        const nextPan = {
          x: curRx - (startRx - start.panX) * ratio,
          y: curRy - (startRy - start.panY) * ratio,
        };
        viewRef.current = { zoom: nextZoom, pan: nextPan };
        setZoom(nextZoom);
        setPan(nextPan);
      }
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        pinchState.current = null;
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);

    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [loading, error]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch" && pinchState.current) return;
    if ((event.target as HTMLElement).closest(".arch-node")) return;
    dragState.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: viewRef.current.pan.x,
      originY: viewRef.current.pan.y,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pinchState.current || !dragState.current) return;
    const nextPan = {
      x: dragState.current.originX + (event.clientX - dragState.current.startX),
      y: dragState.current.originY + (event.clientY - dragState.current.startY),
    };
    viewRef.current = { zoom: viewRef.current.zoom, pan: nextPan };
    setPan(nextPan);
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const handleExportSvg = () => {
    if (!data) return;
    const svg = buildStandaloneSvg(layout, routedEdges, showLabels);
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${data.repository_name}-architecture.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPng = () => {
    if (!data) return;
    const scale = 2; // Crisp Retina 2× PNG
    const svg = buildStandaloneSvg(layout, routedEdges, showLabels);
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new window.Image();

    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(layout.width * scale);
      canvas.height = Math.round(layout.height * scale);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const link = document.createElement("a");
          link.href = pngUrl;
          link.download = `${data.repository_name}-architecture.png`;
          link.click();
          URL.revokeObjectURL(pngUrl);
        }, "image/png");
      }
      URL.revokeObjectURL(url);
    };

    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  if (loading) {
    return (
      <div className="arch-state">
        <Loader2 size={16} className="loading-icon" aria-hidden="true" />
        <span>BUILDING ARCHITECTURE FLOW...</span>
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

  const allPlacedNodes = [...layout.nodeMap.values()];

  return (
    <div className="arch-root">
      {/* Toolbar */}
      <div className="arch-toolbar">
        <div className="arch-group-filters">
          {data.groups
            .filter((g) => g.id !== "FRONTEND_UI")
            .map((group) => {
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
          {hasFrontendGroup && (
            <button
              type="button"
              className={`arch-ctrl-btn${showFrontend ? " is-active" : ""}`}
              onClick={() => setShowFrontend((prev) => !prev)}
            >
              {showFrontend ? "HIDE UI" : "+ FRONTEND"}
            </button>
          )}
          <label className="arch-tests-toggle">
            <input
              type="checkbox"
              checked={includeTests}
              onChange={(event) => {
                setLoading(true);
                setIncludeTests(event.target.checked);
              }}
            />
            TESTS / EXAMPLES
          </label>
          <button
            type="button"
            className={`arch-ctrl-btn${showLabels ? " is-active" : ""}`}
            onClick={() => setShowLabels((prev) => !prev)}
          >
            LABELS
          </button>
          <button
            type="button"
            className={`arch-ctrl-btn${blastHops === 2 ? " is-active" : ""}`}
            onClick={() => setBlastHops((prev) => (prev === 1 ? 2 : 1))}
            title="Highlight 2-hop upstream callers and downstream dependencies (blast radius)"
          >
            {blastHops === 2 ? "2-HOP IMPACT" : "1-HOP IMPACT"}
          </button>
        </div>

        <div className="arch-view-controls">
          <span className="arch-stats">
            {visibleNodes.length} NODES · {visibleEdges.length} LINKS
          </span>
          <button
            type="button"
            className="arch-ctrl-btn"
            onClick={() =>
              setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(2))))
            }
            aria-label="Zoom out"
          >
            <Minus size={12} aria-hidden="true" />
          </button>
          <span className="arch-zoom-label">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="arch-ctrl-btn"
            onClick={() =>
              setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))))
            }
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
            title="Export vector SVG"
          >
            <Download size={12} aria-hidden="true" />
            SVG
          </button>
          <button
            type="button"
            className="arch-ctrl-btn arch-export-png"
            onClick={handleExportPng}
            title="Export crisp 2x PNG image"
          >
            <ImageIcon size={12} aria-hidden="true" />
            PNG
          </button>
        </div>
      </div>

      {/* Main canvas + inspector */}
      <div className="arch-body">
        <div
          ref={canvasRef}
          className="arch-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedId(null);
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
                  markerWidth="6.2"
                  markerHeight="6.2"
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
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#5e8c0a" />
                </marker>
              </defs>

              {/* Tinted domain cluster zones */}
              {layout.clusters.map((cluster) => {
                const isActor =
                  cluster.group.id === "EXTERNAL" ||
                  cluster.group.id === "RUNTIME";
                if (isActor) return null;
                const tagW = Math.max(
                  120,
                  cluster.group.label.length * 7.8 + 20,
                );
                return (
                  <g key={cluster.group.id}>
                    <rect
                      x={cluster.x}
                      y={cluster.y}
                      width={cluster.w}
                      height={cluster.h}
                      rx={12}
                      fill={
                        CLUSTER_COLORS[cluster.group.id] ??
                        "rgba(186,194,162,0.5)"
                      }
                      stroke="#171a16"
                      strokeWidth={1.4}
                    />
                    <rect
                      x={cluster.x + 12}
                      y={cluster.y - 10}
                      width={tagW}
                      height={20}
                      rx={3}
                      fill="#171a16"
                    />
                    <text
                      x={cluster.x + 22}
                      y={cluster.y + 3.5}
                      fill="#e6eed0"
                      fontSize={9.5}
                      fontWeight={700}
                      fontFamily="Courier New, monospace"
                      letterSpacing="0.09em"
                    >
                      {cluster.group.label}
                    </text>
                  </g>
                );
              })}

              {/* Base edges */}
              {routedEdges.map(({ edge, d, labelX, labelY }) => {
                const isHighlighted =
                  activeFocusId !== null && related.edgeIds.has(edge.id);
                if (isHighlighted) return null;
                return (
                  <g key={edge.id} opacity={activeFocusId ? 0.12 : 0.72}>
                    <path
                      d={d}
                      fill="none"
                      stroke="#171a16"
                      strokeWidth={1.25}
                      strokeDasharray={edge.style === "dashed" ? "5 4" : undefined}
                      markerEnd="url(#murphyArrow)"
                    />
                    {showLabels && !activeFocusId && (
                      <g>
                        <rect
                          x={labelX - edge.label.length * 2.8 - 5}
                          y={labelY - 7}
                          width={edge.label.length * 5.6 + 10}
                          height={14}
                          rx={3}
                          fill="#949d7d"
                          fillOpacity={0.9}
                        />
                        <text
                          x={labelX}
                          y={labelY + 3}
                          textAnchor="middle"
                          fontSize={8.5}
                          fontWeight={700}
                          fontFamily="Courier New, monospace"
                          fill="#252b22"
                        >
                          {edge.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Highlighted upstream/downstream edges on top */}
              {routedEdges.map(({ edge, d, labelX, labelY }) => {
                const isHighlighted =
                  activeFocusId !== null && related.edgeIds.has(edge.id);
                if (!isHighlighted) return null;
                const isOutgoing =
                  related.outgoingEdgeIds.has(edge.id) &&
                  !related.incomingEdgeIds.has(edge.id);
                const stroke = isOutgoing ? "#e8561e" : "#5e8c0a";
                const marker = isOutgoing
                  ? "url(#murphyArrowOut)"
                  : "url(#murphyArrowIn)";

                return (
                  <g key={`hl-${edge.id}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={2.4}
                      strokeDasharray={edge.style === "dashed" ? "5 4" : undefined}
                      markerEnd={marker}
                    />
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
                );
              })}
            </svg>

            {/* Interactive node cards */}
            {allPlacedNodes.map((placed) => {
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
                {blastHops === 2 && (
                  <span>
                    IMPACT: {related.incoming.size + related.outgoing.size}
                  </span>
                )}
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
        <span>
          SCROLL TO PAN · PINCH OR +/- TO ZOOM · DRAG TO MOVE · EXPORT SVG / 2× PNG
        </span>
      </div>
    </div>
  );
}

export default ArchitectureDiagram;
