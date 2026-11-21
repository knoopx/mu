import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import type {
  TranscriptItem,
  AssistantUsage,
} from "../../src/plugins/core/lib/agent/transcriptState";
import type { ToolImage } from "../../src/plugins/core/lib/agent/content";
import { toolCallFixture, type ToolFixture } from "./tool";

export const T0 = 1_794_039_240_000;

export const at = (ms: number): number => T0 + ms;

export const min = (m: number): number => m * 60_000;

export const userTurn = (
  id: string,
  text: string,
  minutes: number,
  images?: ToolImage[],
): TranscriptItem => ({
  kind: "user",
  id,
  text,
  ts: at(min(minutes)),
  ...(images === undefined ? {} : { images }),
});

export const usage = (
  input: number,
  output: number,
  cost: number,
  startMin: number,
  endMin: number,
): AssistantUsage => ({
  input,
  output,
  cost,
  genMs: (endMin - startMin) * 1000 * 60,
  startTs: at(startMin * 60_000),
  endTs: at(endMin * 60_000),
});

export const answer = (
  id: string,
  text: string,
  opts: {
    streaming?: boolean;
    stopReason?: string;
    reasoning?: string;
    startTs?: number;
  } = {},
): Extract<TranscriptItem, { kind: "assistant" }> => ({
  kind: "assistant",
  id,
  text,
  streaming: opts.streaming === true,
  ...(opts.streaming === true ? {} : { stopReason: opts.stopReason ?? "stop" }),
  ...(opts.startTs === undefined ? {} : { startTs: opts.startTs }),
  ...(opts.reasoning === undefined ? {} : { reasoning: opts.reasoning }),
});

const stampsOf = (item: TranscriptItem): (number | undefined)[] => {
  if (item.kind === "user") return [item.ts];
  if (item.kind === "assistant")
    return [item.startTs, item.usage?.startTs, item.usage?.endTs];
  if (item.kind === "tool") return [item.startTs, item.usage?.endTs];
  return [];
};

export const clockOf = (items: readonly TranscriptItem[]): number => {
  let last = T0;
  for (const item of items)
    for (const ts of stampsOf(item))
      if (ts !== undefined && ts > last) last = ts;
  return last + 1_500;
};

export const ran = (
  id: string,
  name: string,
  args: Record<string, unknown>,
  output: string,
  ms: number,
  extra?: Partial<ToolFixture>,
): TranscriptItem =>
  toolCallFixture(id, name, args, "ok", output, { startTs: at(ms), ...extra });

const answerText = (result: AgentToolResult<unknown>): string =>
  result.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("\n");

export const failed = (
  id: string,
  name: string,
  args: Record<string, unknown>,
  output: string,
  ms: number,
): TranscriptItem =>
  toolCallFixture(id, name, args, "error", output, { startTs: at(ms) });

export const running = (
  id: string,
  name: string,
  args: Record<string, unknown>,
): TranscriptItem => toolCallFixture(id, name, args, "running", "");

/** A command line run through the shell band, and the answer it left in the log. */
export const bashRun = (
  id: string,
  command: string,
  output: string,
  exitCode: number,
  ms: number,
): TranscriptItem => ({
  kind: "bash",
  id,
  command,
  output,
  status: exitCode === 0 ? "ok" : "error",
  exitCode,
  ts: at(ms),
});

/** A command line the band is still running, with the output it wrote so far. */
export const bashRunning = (
  id: string,
  command: string,
  output: string,
  ms: number,
): TranscriptItem => ({
  kind: "bash",
  id,
  command,
  output,
  status: "running",
  ts: at(ms),
});

/** A command line stopped before it ended, keeping what it had written. */
export const bashStopped = (
  id: string,
  command: string,
  output: string,
  ms: number,
): TranscriptItem => ({
  kind: "bash",
  id,
  command,
  output,
  status: "stopped",
  ts: at(ms),
});
