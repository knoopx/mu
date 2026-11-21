import { useReducer, type Dispatch } from "react";
import {
  contentToText,
  joinTextParts,
  toolImageOf,
  toolImagesOf,
  type ToolImage,
} from "./content";

export interface AssistantUsage {
  input: number;

  output: number;

  cost: number;

  genMs: number;

  startTs: number;

  endTs: number;
}

export type TranscriptItem =
  | {
      kind: "user";
      id: string;
      text: string;
      ts?: number;

      images?: ToolImage[];
    }
  | {
      kind: "assistant";
      id: string;
      text: string;
      streaming: boolean;

      startTs?: number;
      stopReason?: string;
      reasoning?: string;

      usage?: AssistantUsage;
    }
  | {
      kind: "tool";
      id: string;
      toolCallId: string;
      startTs?: number;

      endTs?: number;

      usage?: AssistantUsage;
      name: string;
      args: Record<string, unknown>;
      status: "running" | "ok" | "error";
      output: string;

      details?: unknown;

      image?: ToolImage;
    }
  | {
      kind: "bash";
      id: string;
      command: string;
      output: string;

      /**
       * Where the line stands. A line run through the shell band opens `running`
       * and gathers its output as the command writes it, so the log shows the
       * answer forming rather than waiting for the command to end.
       */
      status: BashRunStatus;

      exitCode?: number;

      ts?: number;
    }
  | { kind: "system"; id: string; text: string };

/**
 * How a command line run outside the agent stands in the log: still writing,
 * answered, answered badly, or stopped before it ended.
 */
export type BashRunStatus = "running" | "ok" | "error" | "stopped";

export type ToolTranscriptItem = Extract<TranscriptItem, { kind: "tool" }>;

export type BashTranscriptItem = Extract<TranscriptItem, { kind: "bash" }>;

export type TranscriptAction =
  | { type: "user"; text: string; ts?: number; images?: ToolImage[] }
  | { type: "assistant_start"; id: string; startTs?: number }
  | { type: "assistant_delta"; id: string; delta: string }
  | { type: "assistant_thinking"; id: string; delta: string }
  | {
      type: "assistant_end";
      id: string;
      stopReason: string;
      usage?: AssistantUsage;
    }
  | {
      type: "tool_start";
      toolCallId: string;
      name: string;
      args: Record<string, unknown>;
      startTs?: number;
    }
  | {
      type: "tool_call";
      toolCallId: string;
      name: string;
      args: Record<string, unknown>;
      startTs?: number;
    }
  | {
      type: "tool_update";
      toolCallId: string;
      delta: string;

      details?: unknown;
    }
  | {
      type: "tool_end";
      toolCallId: string;
      ok: boolean;
      output: string;
      details?: unknown;
      image?: ToolImage;
      endTs?: number;
    }
  | { type: "tool_usage"; toolCallId: string; usage: AssistantUsage }
  | { type: "bash_start"; id: string; command: string; ts?: number }
  | { type: "bash_delta"; id: string; delta: string }
  | {
      type: "bash_end";
      id: string;
      command: string;
      output: string;
      exitCode?: number;

      /** The line was stopped while it ran, so it has no answer of its own. */
      stopped?: boolean;

      ts?: number;
    }
  | { type: "system"; text: string }
  | { type: "settled"; aborted: boolean }
  | { type: "queue"; steering: string[]; followUp: string[] }
  | { type: "clear" }
  | { type: "restore"; items: TranscriptItem[] };

export interface TranscriptState {
  items: TranscriptItem[];
  isStreaming: boolean;
  queue: { steering: string[]; followUp: string[] };
}

export interface TranscriptStateApi extends TranscriptState {
  dispatch: Dispatch<TranscriptAction>;
}

let seq = 0;

function runningToolItem(action: {
  toolCallId: string;
  name: string;
  args: Record<string, unknown>;
  startTs?: number;
}): ToolTranscriptItem {
  return {
    kind: "tool",
    id: action.toolCallId,
    toolCallId: action.toolCallId,
    name: action.name,
    args: action.args,
    status: "running",
    output: "",
    details: undefined,
    ...(action.startTs === undefined ? {} : { startTs: action.startTs }),
  };
}

export function nextItemId(
  kind: "user" | "assistant" | "system" | "tool" | "bash",
): string {
  return `${kind}-${++seq}`;
}

function createTranscriptState(
  items: TranscriptItem[] = [],
  isStreaming = false,
): TranscriptState {
  return { items, isStreaming, queue: { steering: [], followUp: [] } };
}

function findToolIndex(items: TranscriptItem[], toolCallId: string): number {
  return items.findIndex(
    (it) => it.kind === "tool" && it.toolCallId === toolCallId,
  );
}

type ActionOf<T extends TranscriptAction["type"]> = Extract<
  TranscriptAction,
  { type: T }
>;

type AssistantItem = Extract<TranscriptItem, { kind: "assistant" }>;

function rewriteAssistant(
  state: TranscriptState,
  id: string,
  rewrite: (item: AssistantItem) => AssistantItem,
): TranscriptState {
  return {
    ...state,
    items: state.items.map((item) =>
      item.kind === "assistant" && item.id === id ? rewrite(item) : item,
    ),
  };
}

function rewriteCommand(
  state: TranscriptState,
  selected: (item: ToolTranscriptItem) => boolean,
  rewrite: (item: ToolTranscriptItem) => ToolTranscriptItem,
): TranscriptState {
  return {
    ...state,
    items: state.items.map((item) =>
      item.kind === "tool" && selected(item) ? rewrite(item) : item,
    ),
  };
}

const appendRow = (
  state: TranscriptState,
  item: TranscriptItem,
): TranscriptState => ({ ...state, items: [...state.items, item] });

const appendUser = (
  state: TranscriptState,
  action: ActionOf<"user">,
): TranscriptState =>
  appendRow(state, {
    kind: "user",
    id: nextItemId("user"),
    text: action.text,
    ...(action.ts === undefined ? {} : { ts: action.ts }),
    ...(action.images === undefined || action.images.length === 0
      ? {}
      : { images: action.images }),
  });

function findBashIndex(items: TranscriptItem[], id: string): number {
  return items.findIndex((it) => it.kind === "bash" && it.id === id);
}

const startBash = (
  state: TranscriptState,
  action: ActionOf<"bash_start">,
): TranscriptState =>
  appendRow(state, {
    kind: "bash",
    id: action.id,
    command: action.command,
    output: "",
    status: "running",
    ...(action.ts === undefined ? {} : { ts: action.ts }),
  });

// Output the command wrote arrives in pieces while it stands running. A row that
// already answered, or that went away with the log, takes nothing.
const appendBashDelta = (
  state: TranscriptState,
  action: ActionOf<"bash_delta">,
): TranscriptState => {
  const at = findBashIndex(state.items, action.id);
  if (at < 0) return state;
  const row = state.items[at] as BashTranscriptItem;
  if (row.status !== "running") return state;

  const items = state.items.slice();
  items[at] = { ...row, output: row.output + action.delta };
  return { ...state, items };
};

const statusOfEnd = (
  exitCode: number | undefined,
  stopped: boolean,
): BashRunStatus => {
  if (stopped) return "stopped";
  if (exitCode === undefined) return "stopped";
  return exitCode === 0 ? "ok" : "error";
};

// The answer the command gave replaces what the row gathered while it ran, so the
// log holds the same words the session holds. A line that broke on the way leaves
// no answer of its own, and the row keeps what it managed to write.
const endBash = (
  state: TranscriptState,
  action: ActionOf<"bash_end">,
): TranscriptState => {
  const status = statusOfEnd(action.exitCode, action.stopped === true);
  const at = findBashIndex(state.items, action.id);

  if (at < 0)
    return appendRow(state, {
      kind: "bash",
      id: action.id,
      command: action.command,
      output: action.output,
      status,
      ...(action.exitCode === undefined ? {} : { exitCode: action.exitCode }),
      ...(action.ts === undefined ? {} : { ts: action.ts }),
    });

  const row = state.items[at] as BashTranscriptItem;
  const items = state.items.slice();
  items[at] = {
    ...row,
    status,
    output: action.output === "" ? row.output : action.output,
    ...(action.exitCode === undefined ? {} : { exitCode: action.exitCode }),
    ...(action.ts === undefined ? {} : { ts: action.ts }),
  };
  return { ...state, items };
};

const appendSystem = (
  state: TranscriptState,
  action: ActionOf<"system">,
): TranscriptState =>
  appendRow(state, {
    kind: "system",
    id: nextItemId("system"),
    text: action.text,
  });

const startAssistant = (
  state: TranscriptState,
  action: ActionOf<"assistant_start">,
): TranscriptState => ({
  ...state,
  isStreaming: true,
  items: [
    ...state.items,
    {
      kind: "assistant",
      id: action.id,
      text: "",
      streaming: true,
      ...(action.startTs === undefined ? {} : { startTs: action.startTs }),
    },
  ],
});

const assistantDelta = (
  state: TranscriptState,
  action: ActionOf<"assistant_delta">,
): TranscriptState =>
  rewriteAssistant(state, action.id, (item) => ({
    ...item,
    text: item.text + action.delta,
    streaming: true,
  }));

const assistantThinking = (
  state: TranscriptState,
  action: ActionOf<"assistant_thinking">,
): TranscriptState =>
  rewriteAssistant(state, action.id, (item) => ({
    ...item,
    reasoning: (item.reasoning ?? "") + action.delta,
    streaming: true,
  }));

const assistantEnd = (
  state: TranscriptState,
  action: ActionOf<"assistant_end">,
): TranscriptState =>
  rewriteAssistant(state, action.id, (item) => ({
    ...item,
    streaming: false,
    stopReason: action.stopReason,
    usage: action.usage !== undefined ? action.usage : item.usage,
  }));

function openToolCall(
  state: TranscriptState,
  action: ActionOf<"tool_call">,
): TranscriptState {
  const at = findToolIndex(state.items, action.toolCallId);
  if (at < 0)
    return {
      ...state,
      isStreaming: true,
      items: [...state.items, runningToolItem(action)],
    };
  const opened = state.items[at] as ToolTranscriptItem;
  if (opened.status !== "running") return state;
  const items = state.items.slice();
  items[at] = {
    ...opened,
    name: action.name === "" ? opened.name : action.name,
    args: action.args,
  };
  return { ...state, items };
}

function startCommand(
  state: TranscriptState,
  action: ActionOf<"tool_start">,
): TranscriptState {
  const at = findToolIndex(state.items, action.toolCallId);

  if (at < 0)
    return {
      ...state,
      isStreaming: true,
      items: [...state.items, runningToolItem(action)],
    };
  const started = state.items[at] as ToolTranscriptItem;
  const items = state.items.slice();
  items[at] = {
    ...started,
    name: action.name === "" ? started.name : action.name,
    args: action.args,
    ...(action.startTs === undefined ? {} : { startTs: action.startTs }),
  };
  return { ...state, isStreaming: true, items };
}

const toolUpdate = (
  state: TranscriptState,
  action: ActionOf<"tool_update">,
): TranscriptState =>
  rewriteCommand(
    state,
    (item) =>
      item.toolCallId === action.toolCallId && item.status === "running",
    (item) => ({
      ...item,
      output: item.output + action.delta,
      ...(action.details === undefined ? {} : { details: action.details }),
    }),
  );

const toolEnd = (
  state: TranscriptState,
  action: ActionOf<"tool_end">,
): TranscriptState =>
  rewriteCommand(
    state,
    (item) => item.toolCallId === action.toolCallId,
    (item) => ({
      ...item,
      status: action.ok ? "ok" : "error",
      output: action.output || item.output,
      details: action.details !== undefined ? action.details : item.details,
      image: action.image !== undefined ? action.image : item.image,
      ...(action.endTs === undefined ? {} : { endTs: action.endTs }),
    }),
  );

const toolUsage = (
  state: TranscriptState,
  action: ActionOf<"tool_usage">,
): TranscriptState =>
  rewriteCommand(
    state,
    (item) => item.toolCallId === action.toolCallId && item.usage === undefined,
    (item) => ({ ...item, usage: action.usage }),
  );

function settleItem(item: TranscriptItem, aborted: boolean): TranscriptItem {
  if (item.kind === "assistant" && item.streaming)
    return { ...item, streaming: false, stopReason: "aborted" };
  if (item.kind !== "tool" || item.status !== "running") return item;
  if (item.output !== "") return { ...item, status: "error" };

  return {
    ...item,
    status: "error",
    output: aborted ? "Interrupted before it ran" : "Never ran",
  };
}

const settleRun = (
  state: TranscriptState,
  action: ActionOf<"settled">,
): TranscriptState => ({
  ...state,
  isStreaming: false,
  items: state.items.map((item) => settleItem(item, action.aborted)),
});

export function transcriptReducer(
  state: TranscriptState,
  action: TranscriptAction,
): TranscriptState {
  switch (action.type) {
    case "user":
      return appendUser(state, action);
    case "assistant_start":
      return startAssistant(state, action);
    case "assistant_delta":
      return assistantDelta(state, action);
    case "assistant_thinking":
      return assistantThinking(state, action);
    case "assistant_end":
      return assistantEnd(state, action);
    case "tool_call":
      return openToolCall(state, action);
    case "tool_start":
      return startCommand(state, action);
    case "tool_update":
      return toolUpdate(state, action);
    case "tool_end":
      return toolEnd(state, action);
    case "tool_usage":
      return toolUsage(state, action);
    case "bash_start":
      return startBash(state, action);
    case "bash_delta":
      return appendBashDelta(state, action);
    case "bash_end":
      return endBash(state, action);
    case "system":
      return appendSystem(state, action);
    case "settled":
      return settleRun(state, action);
    case "queue":
      return {
        ...state,
        queue: { steering: action.steering, followUp: action.followUp },
      };
    case "clear":
      return { ...state, items: [] };
    case "restore":
      return { ...state, items: action.items };
  }
}

interface SessionMessagePart {
  type?: string;
  id?: string;
  name?: string;
  thinking?: string;
  arguments?: Record<string, unknown>;
}

interface SessionUsage {
  input?: number;
  output?: number;
  cost?: { total?: number };
}

interface SessionMessage {
  role?: string;
  content?: unknown;
  details?: unknown;
  isError?: boolean;
  toolCallId?: string;

  command?: string;

  output?: string;
  exitCode?: number;

  /** The line was stopped before it ended, so it has no code of its own. */
  cancelled?: boolean;

  timestamp?: number;

  durationMs?: number;

  usage?: SessionUsage;
}

const num = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? v : 0;

function assistantUsageOf(m: SessionMessage): AssistantUsage | undefined {
  const usage = m.usage;
  if (usage === undefined || usage === null) return undefined;
  const startTs = num(m.timestamp);
  const genMs = num(m.durationMs) || Math.max(0, Date.now() - startTs);
  return {
    input: num(usage.input),
    output: num(usage.output),
    cost: num(usage.cost?.total),
    genMs,
    startTs,
    endTs: startTs + genMs,
  };
}

function thinkingOf(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return (content as SessionMessagePart[])
    .filter(
      (part) =>
        part &&
        part.type === "thinking" &&
        typeof part.thinking === "string" &&
        part.thinking !== "",
    )
    .map((part) => part.thinking as string)
    .join("\n\n");
}

interface ToolResult {
  ok: boolean;
  output: string;
  details?: unknown;
  image?: ToolImage;
  endTs?: number;
}

function indexToolResults(
  messages: readonly SessionMessage[],
): Map<string, ToolResult> {
  const results = new Map<string, ToolResult>();
  for (const m of messages) {
    if (m.role !== "toolResult" || !m.toolCallId) continue;
    const endTs = num(m.timestamp);
    results.set(m.toolCallId, {
      ok: m.isError !== true,
      output: contentToText(m.content),
      details: m.details,
      image: toolImageOf(m.content),
      ...(endTs === 0 ? {} : { endTs }),
    });
  }
  return results;
}

function userItem(m: SessionMessage): TranscriptItem | undefined {
  const text = contentToText(m.content);
  const images = toolImagesOf(m.content);
  if (text === "" && images.length === 0) return undefined;
  const ts = num(m.timestamp);
  return {
    kind: "user",
    id: nextItemId("user"),
    text,
    ...(ts === 0 ? {} : { ts }),
    ...(images.length === 0 ? {} : { images }),
  };
}

function assistantItem(m: SessionMessage): TranscriptItem | undefined {
  const text = joinTextParts(m.content, "");
  const reasoning = thinkingOf(m.content);
  if (text === "" && reasoning === "") return undefined;
  const usage = assistantUsageOf(m);
  return {
    kind: "assistant",
    id: nextItemId("assistant"),
    text,
    streaming: false,
    stopReason: "stop",
    ...(reasoning === "" ? {} : { reasoning }),
    ...(usage === undefined ? {} : { usage }),
  };
}

function bashItem(m: SessionMessage): TranscriptItem | undefined {
  if (typeof m.command !== "string" || m.command === "") return undefined;
  const ts = num(m.timestamp);
  return {
    kind: "bash",
    id: nextItemId("bash"),
    command: m.command,
    output: m.output ?? "",
    status: statusOfEnd(
      typeof m.exitCode === "number" ? m.exitCode : undefined,
      m.cancelled === true,
    ),
    ...(typeof m.exitCode === "number" ? { exitCode: m.exitCode } : {}),
    ...(ts === 0 ? {} : { ts }),
  };
}

function toolItemOf(
  part: SessionMessagePart,
  toolCallId: string,
  result: ToolResult | undefined,
): ToolTranscriptItem {
  return {
    kind: "tool",
    id: toolCallId,
    toolCallId,
    name: part.name ?? "",
    args: part.arguments ?? {},
    status: result?.ok === false ? "error" : "ok",
    output: result?.output ?? "",
    details: result?.details,
    ...(result?.endTs === undefined ? {} : { endTs: result.endTs }),
    ...(result?.image === undefined ? {} : { image: result.image }),
  };
}

function withUsage(
  items: ToolTranscriptItem[],
  usage: AssistantUsage | undefined,
): ToolTranscriptItem[] {
  const last = items[items.length - 1];
  if (usage === undefined || last === undefined) return items;
  const joined = [...items];
  joined[joined.length - 1] = { ...last, usage };
  return joined;
}

function toolItems(
  m: SessionMessage,
  results: Map<string, ToolResult>,
  usage?: AssistantUsage,
): ToolTranscriptItem[] {
  const parts = Array.isArray(m.content)
    ? (m.content as SessionMessagePart[])
    : [];
  const items: ToolTranscriptItem[] = [];
  for (const part of parts) {
    if (!part || part.type !== "toolCall" || !part.name) continue;
    const toolCallId = part.id ?? nextItemId("tool");
    items.push(toolItemOf(part, toolCallId, results.get(toolCallId)));
  }

  return withUsage(items, usage);
}

export function transcriptItemsFromMessages(
  messages: readonly unknown[],
): TranscriptItem[] {
  const parsed = messages as readonly SessionMessage[];
  const results = indexToolResults(parsed);
  const items: TranscriptItem[] = [];
  for (const m of parsed) {
    if (m.role === "user") {
      const item = userItem(m);
      if (item) items.push(item);
      continue;
    }
    if (m.role === "bashExecution") {
      const item = bashItem(m);
      if (item) items.push(item);
      continue;
    }
    if (m.role !== "assistant") continue;
    const item = assistantItem(m);
    const usage = assistantUsageOf(m);
    if (item) items.push(item);

    items.push(
      ...toolItems(m, results, item === undefined ? usage : undefined),
    );
  }
  return items;
}
export function useTranscriptState(
  initial?: TranscriptItem[],
  isStreaming = false,
): TranscriptStateApi {
  const [state, dispatch] = useReducer(transcriptReducer, initial, (items) =>
    createTranscriptState(items, isStreaming),
  );
  return { ...state, dispatch };
}
