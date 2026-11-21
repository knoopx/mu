import {
  generateGraphData,
  graphLaneCount,
  type GraphNode,
  type IconName,
} from "adwaita-gpuix";
import type {
  SessionEntry,
  SessionTreeNode,
} from "@earendil-works/pi-coding-agent";
import {
  contentToText,
  imageBlocksOf,
  type ImageBlock,
} from "../agent/content";
import { fitOneLine } from "../../../../utils/truncate";
import { clamp } from "../../../../utils/clamp";
import { isSnapcompactDetails } from "../../../snapcompact/lib/archive";
import { detailsNote } from "../../../snapcompact/lib/note";
import { relativeAge } from "../utils/time";
import { toolIconFor } from "../plugin/surfaces";
import { host } from "../../../registry";

export type TreeFilter =
  | "no-tools"
  | "default"
  | "user-only"
  | "labeled-only"
  | "all";

export const TREE_FILTERS: TreeFilter[] = [
  "no-tools",
  "default",
  "user-only",
  "labeled-only",
  "all",
];

export const DEFAULT_TREE_FILTER: TreeFilter = "no-tools";

export const TREE_FILTER_LABEL: Record<TreeFilter, string> = {
  "no-tools": "no tools",
  default: "messages",
  "user-only": "user only",
  "labeled-only": "labeled",
  all: "everything",
};

export type TreeRole = "user" | "assistant" | "tool" | "summary" | "system";

export interface TreeRow {
  id: string;

  parentId: string | null;

  role: TreeRole;

  icon: IconName;

  text: string;

  meta: string;

  label?: string;

  active: boolean;

  leaf: boolean;

  search: string;
}

export interface TreeModel {
  rows: TreeRow[];
  graph: GraphNode[];
  laneCount: number;

  leafIndex: number;

  total: number;
}

interface MessageLike {
  role: string;
  content?: unknown;
  toolName?: string;
  isError?: boolean;
  stopReason?: string;
  model?: string;
  provider?: string;
}

const ROLE_ICON: Record<TreeRole, IconName> = {
  user: "person",
  assistant: "smartToy",
  tool: "terminal",
  summary: "contentCut",
  system: "info",
};

export const EMPTY_MODEL: TreeModel = {
  rows: [],
  graph: [],
  laneCount: 0,
  leafIndex: 0,
  total: 0,
};

const oneLine = (value: string, max = 160): string => fitOneLine(value, max);

function entryTime(entry: SessionEntry): string {
  const ts = (entry as { timestamp?: unknown }).timestamp;
  if (typeof ts !== "string" && typeof ts !== "number") return "";
  const date = new Date(ts);
  return Number.isNaN(date.getTime()) ? "" : relativeAge(date);
}

function toolText(msg: MessageLike): string {
  const out = contentToText(msg.content);
  const name = msg.toolName ?? "tool";
  return oneLine(out.length > 0 ? `${name} ${out}` : name);
}

interface EntryDescription {
  role: TreeRole;
  text: string;
  meta: string;
}

type EntryRow = { role: TreeRole; text: string };

type EntryKind = Exclude<SessionEntry["type"], "message">;

const ENTRY_ROWS: {
  [K in EntryKind]?: (entry: Extract<SessionEntry, { type: K }>) => EntryRow;
} = {
  compaction: (entry) => ({
    role: "summary",

    text: isSnapcompactDetails(entry.details)
      ? detailsNote(entry.details)
      : `Compacted · ${oneLine(entry.summary)}`,
  }),
  branch_summary: (entry) => ({
    role: "summary",
    text: `Branch summary · ${oneLine(entry.summary)}`,
  }),
  model_change: (entry) => ({
    role: "system",
    text: `Model → ${entry.provider}/${entry.modelId}`,
  }),
  thinking_level_change: (entry) => ({
    role: "system",
    text: `Thinking → ${entry.thinkingLevel}`,
  }),
  session_info: (entry) => ({
    role: "system",
    text: `Name → ${entry.name ?? ""}`,
  }),
  label: (entry) => ({
    role: "system",
    text: `Label → ${entry.label ?? "(cleared)"}`,
  }),
  context_edit: (entry) => ({
    role: "system",
    text: `Context edit → ${entry.targetId}`,
  }),
  custom_message: (entry) => ({
    role: "system",
    text: `Custom · ${oneLine(contentToText(entry.content))}`,
  }),
  custom: (entry) => ({ role: "system", text: `Custom · ${entry.customType}` }),
  usage: (entry) => ({
    role: "system",
    text: `Usage · ${entry.kind} ${entry.provider}/${entry.model}`,
  }),
};

function describeMessage(msg: MessageLike, age: string): EntryDescription {
  const text = oneLine(contentToText(msg.content));
  if (msg.role === "user")
    return { role: "user", text: text || "(empty message)", meta: age };
  if (msg.role === "toolResult")
    return {
      role: "tool",
      text: toolText(msg),
      meta: msg.isError === true ? `error · ${age}` : age,
    };
  if (msg.role === "assistant") {
    const stopped =
      !!msg.stopReason &&
      msg.stopReason !== "stop" &&
      msg.stopReason !== "toolUse";
    return {
      role: "assistant",
      text: text || (stopped ? `(${msg.stopReason})` : "(tool calls)"),
      meta: msg.model ? `${msg.model} · ${age}` : age,
    };
  }
  return { role: "system", text: text || msg.role, meta: age };
}

function describeEntry(entry: SessionEntry): EntryDescription {
  const age = entryTime(entry);
  if (entry.type === "message")
    return describeMessage(entry.message as unknown as MessageLike, age);
  const row = ENTRY_ROWS[entry.type as EntryKind] as
    | ((entry: SessionEntry) => EntryRow)
    | undefined;
  return {
    ...(row?.(entry) ?? { role: "system", text: entry.type }),
    meta: age,
  };
}

function isBookkeeping(entry: SessionEntry): boolean {
  return (
    entry.type === "label" ||
    entry.type === "context_edit" ||
    entry.type === "custom" ||
    entry.type === "model_change" ||
    entry.type === "thinking_level_change" ||
    entry.type === "session_info"
  );
}

function messageOf(entry: SessionEntry): MessageLike {
  return (entry as { message?: MessageLike }).message ?? { role: "unknown" };
}

function hasToolCallOnlyText(entry: SessionEntry): boolean {
  const msg = messageOf(entry);
  if (msg === undefined) return false;
  return contentToText(msg.content).trim().length === 0;
}

function passesFilter(
  node: SessionTreeNode,
  filter: TreeFilter,
  leafId: string | null,
): boolean {
  const entry = node.entry;
  if (entry.type === "usage") return false;
  if (filter === "labeled-only")
    return node.label !== undefined && node.label.length > 0;
  if (filter === "all") return true;
  const isLeaf = leafId !== null && entry.id === leafId;
  if (entry.type === "message") return messagePasses(entry, filter, isLeaf);
  if (filter === "user-only") return false;
  return !isBookkeeping(entry);
}

function messagePasses(
  entry: SessionEntry,
  filter: TreeFilter,
  isLeaf: boolean,
): boolean {
  const role = messageOf(entry).role;
  if (role === "assistant" && !isLeaf && hasToolCallOnlyText(entry))
    return false;
  if (role === "toolResult" && filter === "no-tools") return false;
  if (filter === "user-only") return role === "user";
  return true;
}

function timestampOf(node: SessionTreeNode): number {
  const ts = (node.entry as { timestamp?: unknown }).timestamp;
  const value =
    typeof ts === "string"
      ? Date.parse(ts)
      : typeof ts === "number"
        ? ts
        : Number.NaN;
  return Number.isFinite(value) ? value : 0;
}

function flattenTree(
  roots: readonly SessionTreeNode[],
  leafId: string | null,
): SessionTreeNode[] {
  const active = new Map<SessionTreeNode, boolean>();
  const preOrder: SessionTreeNode[] = [];
  const walk: SessionTreeNode[] = [...roots];
  while (walk.length > 0) {
    const node = walk.pop() as SessionTreeNode;
    preOrder.push(node);
    for (const child of node.children) walk.push(child);
  }
  for (let i = preOrder.length - 1; i >= 0; i--) {
    const node = preOrder[i] as SessionTreeNode;
    let holds = leafId !== null && node.entry.id === leafId;
    for (const child of node.children)
      if (active.get(child) === true) holds = true;
    active.set(node, holds);
  }

  // A point stands above the points it led to, and the line conversation
  // stands on is read last, so it comes nearest the bottom of the panel.
  const rank = (node: SessionTreeNode): number =>
    (active.get(node) === true ? 1_000_000_000_000 : 0) + timestampOf(node);

  const pushChildren = (
    stack: SessionTreeNode[],
    nodes: readonly SessionTreeNode[],
  ): void => {
    for (const node of [...nodes].sort((a, b) => rank(b) - rank(a)))
      stack.push(node);
  };

  const pre: SessionTreeNode[] = [];
  const stack: SessionTreeNode[] = [];
  pushChildren(stack, roots);
  while (stack.length > 0) {
    const node = stack.pop() as SessionTreeNode;
    pre.push(node);
    pushChildren(stack, node.children);
  }

  return pre;
}
function pathNodes(
  tree: readonly SessionTreeNode[],
  id: string,
): SessionTreeNode[] {
  const byId = new Map<string, SessionTreeNode>();
  const walk = [...tree];
  while (walk.length > 0) {
    const node = walk.pop() as SessionTreeNode;
    if (!byId.has(node.entry.id)) byId.set(node.entry.id, node);
    for (const child of node.children) walk.push(child);
  }

  const chain: SessionTreeNode[] = [];
  const seen = new Set<string>();
  let cursor: string | null = id;
  while (cursor !== null && !seen.has(cursor)) {
    seen.add(cursor);
    const node = byId.get(cursor);
    if (node === undefined) break;
    chain.push(node);
    cursor = node.entry.parentId;
  }
  return chain.reverse();
}

export function entryImagesOf(entry: SessionEntry | undefined): ImageBlock[] {
  if (entry === undefined) return [];
  if (entry.type === "custom_message") return imageBlocksOf(entry.content);
  if (entry.type !== "message") return [];
  const message = entry.message as { role?: unknown; content?: unknown };
  return message.role === "user" ? imageBlocksOf(message.content) : [];
}

export function pathMessages(
  tree: readonly SessionTreeNode[],
  id: string,
): unknown[] {
  const out: unknown[] = [];
  for (const node of pathNodes(tree, id)) {
    const entry = node.entry;
    if (entry.type === "message") out.push(entry.message);
  }
  return out;
}

export function pathStartTs(
  tree: readonly SessionTreeNode[],
  id: string,
): number | undefined {
  let oldest: number | undefined;
  for (const node of pathNodes(tree, id)) {
    const ts = timestampOf(node);
    if (ts > 0 && (oldest === undefined || ts < oldest)) oldest = ts;
  }
  return oldest;
}

function activePathOf(
  parentOf: ReadonlyMap<string, string | null>,
  leafId: string | null,
): Set<string> {
  const path = new Set<string>();
  let cursor = leafId;
  while (cursor !== null && cursor !== undefined) {
    path.add(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return path;
}

function nearestVisibleAncestor(
  id: string,
  parentOf: ReadonlyMap<string, string | null>,
  visibleIds: ReadonlySet<string>,
): string | null {
  let current = parentOf.get(id) ?? null;
  while (current !== null) {
    if (visibleIds.has(current)) return current;
    current = parentOf.get(current) ?? null;
  }
  return null;
}

const queryTokens = (query: string): string[] =>
  query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);

const rowSearchText = (
  described: EntryDescription,
  label: string | undefined,
  entryType: string,
): string =>
  `${described.text} ${described.meta} ${label ?? ""} ${entryType}`.toLowerCase();

const matchesQuery = (search: string, tokens: readonly string[]): boolean =>
  tokens.length === 0 || tokens.every((token) => search.includes(token));

const rowIcon = (described: EntryDescription, entry: SessionEntry): IconName =>
  described.role === "tool"
    ? toolIconFor(host(), messageOf(entry).toolName ?? "")
    : ROLE_ICON[described.role];

function leafRowIdOf(
  rows: readonly TreeRow[],
  leafId: string | null,
  parentOf: ReadonlyMap<string, string | null>,
): string | null {
  const direct = rows.find((row) => row.leaf);
  if (direct !== undefined) return direct.id;
  let current = leafId;
  while (current !== null && current !== undefined) {
    const row = rows.find((candidate) => candidate.id === current);
    if (row !== undefined) return row.id;
    current = parentOf.get(current) ?? null;
  }
  return null;
}

// The gutter draws a dot above the lines running down to the points it led to,
// so the graph is fed the tree backwards: a row waits below for its children
// rather than for its parent, and it waits for them in the order the old panel
// drew them: the child holding the line conversation stands on carries that
// row's lane straight on, and the lines left behind fan out beside it, the most
// recent left behind nearest the lane being kept. Read that way the gutter
// holds the same lanes the tree drew when it was read the other way round,
// flipped over — checked against the old shape for trees with one line left
// behind, three, four, and forks at two depths, under every filter.
function carriedChildOf(
  rows: readonly TreeRow[],
  index: TreeIndex,
  leafRowId: string | null,
): Map<string, string> {
  const carries = new Map<string, string>();
  let child = leafRowId;
  while (child !== null && child !== undefined) {
    const parent = rows[index.at.get(child) ?? -1]?.parentId ?? null;
    if (parent === null) break;
    carries.set(parent, child);
    child = parent;
  }
  return carries;
}

function graphRows(
  index: TreeIndex,
  rows: readonly TreeRow[],
  carries: ReadonlyMap<string, string>,
): Array<{ id: string; parents: string[] }> {
  return rows.map((row) => {
    const behind = [...(index.childrenOf.get(row.id) ?? [])].reverse();
    const carried = carries.get(row.id);
    if (carried === undefined) return { id: row.id, parents: behind };
    return {
      id: row.id,
      parents: [carried, ...behind.filter((id) => id !== carried)],
    };
  });
}

export interface TreeIndex {
  at: Map<string, number>;

  childrenOf: Map<string, string[]>;
}

export function indexRows(rows: readonly TreeRow[]): TreeIndex {
  const at = new Map<string, number>();
  const childrenOf = new Map<string, string[]>();
  rows.forEach((row, index) => {
    at.set(row.id, index);
    if (row.parentId === null) return;
    const children = childrenOf.get(row.parentId) ?? [];
    children.push(row.id);
    childrenOf.set(row.parentId, children);
  });
  return { at, childrenOf };
}

export function descendRow(
  rows: readonly TreeRow[],
  index: TreeIndex,
  sel: number,
): number | undefined {
  const current = rows[sel];
  if (current === undefined) return undefined;
  let id = current.id;
  for (;;) {
    const children = index.childrenOf.get(id) ?? [];
    if (children.length !== 1) return index.at.get(children[0] ?? id);
    id = children[0] as string;
  }
}

export function ascendRow(
  rows: readonly TreeRow[],
  index: TreeIndex,
  sel: number,
): number | undefined {
  const current = rows[sel];
  if (current === undefined) return undefined;
  let id = current.id;
  for (;;) {
    const parent = rows[index.at.get(id) ?? 0]?.parentId ?? null;
    if (parent === null) return index.at.get(id);
    const siblings = index.childrenOf.get(parent) ?? [];
    const at = index.at.get(id);
    if (siblings.length > 1 && at !== undefined && at < sel) return at;
    id = parent;
  }
}

// Where the cursor stands among the rows. It is read off the rows while they
// are being drawn, never put there afterwards: a panel that draws the cursor
// somewhere and then corrects it paints the wrong row for a frame, and the
// person watches the cursor walk. The point the cursor stands on is named, so a
// rebuild — a filter, a query, a fresh answer — hands it the same point rather
// than the same number, and a point the rebuild dropped gives way to the point
// the session stands on.
export function treeCursorOf(
  rows: readonly TreeRow[],
  leafIndex: number,
  stoodOn: string | null,
): number {
  if (rows.length === 0) return 0;
  if (stoodOn !== null) {
    const kept = rows.findIndex((row) => row.id === stoodOn);
    if (kept >= 0) return kept;
  }
  return clamp(leafIndex, rows.length - 1);
}

export function buildTreeModel(
  tree: readonly SessionTreeNode[],
  leafId: string | null,
  filter: TreeFilter = DEFAULT_TREE_FILTER,
  query = "",
): TreeModel {
  const flat = flattenTree(tree, leafId);
  if (flat.length === 0) return { ...EMPTY_MODEL };

  const parentOf = new Map<string, string | null>();
  for (const node of flat) parentOf.set(node.entry.id, node.entry.parentId);

  const visible = flat.filter((node) => passesFilter(node, filter, leafId));
  const visibleIds = new Set(visible.map((node) => node.entry.id));
  const activePath = activePathOf(parentOf, leafId);
  const tokens = queryTokens(query);

  const rows: TreeRow[] = [];
  for (const node of visible) {
    const entry = node.entry;
    const described = describeEntry(entry);
    const search = rowSearchText(described, node.label, entry.type);
    if (!matchesQuery(search, tokens)) continue;
    rows.push({
      id: entry.id,
      parentId: nearestVisibleAncestor(entry.id, parentOf, visibleIds),
      role: described.role,
      icon: rowIcon(described, entry),
      text: described.text,
      meta: described.meta,
      label: node.label,
      active: activePath.has(entry.id),
      leaf: leafId !== null && entry.id === leafId,
      search,
    });
  }

  const index = indexRows(rows);
  const leafRowId = leafRowIdOf(rows, leafId, parentOf);
  const graph = generateGraphData(
    graphRows(index, rows, carriedChildOf(rows, index, leafRowId)),
  );

  return {
    rows,
    graph,
    laneCount: graphLaneCount(graph),
    leafIndex: index.at.get(leafRowId ?? "") ?? 0,
    total: visible.length,
  };
}
