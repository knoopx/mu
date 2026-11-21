import { commandTextOf, pathTextOf } from "../agent/toolInput";
import { commandShapeOf, EMPTY_SHAPE } from "./command";
import { FILE_TEXT_KEYS } from "./budgets";
import type { ToolTranscriptItem } from "../agent/transcriptState";
import type { CallPhase, CallPicture, CallShape, CallStatus } from "./types";

export interface CallContext {
  readFile?(path: string): string | null;
}

const statusOf = (item: ToolTranscriptItem): CallStatus =>
  item.status === "ok" ? "ok" : item.status === "error" ? "error" : "running";

export function callPhaseOf(call: {
  status: CallStatus;
  output?: string;
  details?: unknown;
}): CallPhase {
  if (call.status !== "running") return "done";
  return (call.output ?? "").trim() === "" && call.details === undefined
    ? "input"
    : "answer";
}

function pictureOf(item: ToolTranscriptItem): CallPicture | undefined {
  const image = item.image;
  if (image === undefined || image.src.trim() === "") return undefined;
  return {
    src: image.src,
    mimeType: image.mimeType.trim() === "" ? "image" : image.mimeType,
    bytes: Number.isFinite(image.bytes) ? image.bytes : 0,
  };
}

export function callShapeOf(
  item: ToolTranscriptItem,
  context: CallContext = {},
): CallShape {
  const args = item.args ?? {};
  const command = commandTextOf(args);
  const picture = pictureOf(item);

  return {
    tool: item.name.toLowerCase(),
    status: statusOf(item),
    phase: callPhaseOf(item),
    args,
    path: pathTextOf(args),
    command,
    shape: command === "" ? EMPTY_SHAPE : commandShapeOf(command),
    output: item.output,
    details: item.details,
    ...(picture === undefined ? {} : { picture }),
    ...(context.readFile === undefined ? {} : { readFile: context.readFile }),
  };
}

export const argTextOf = (call: CallShape, key: string): string => {
  const value = call.args[key];
  return typeof value === "string" ? value : "";
};

export const fileTextOf = (call: CallShape): string => {
  for (const key of FILE_TEXT_KEYS) {
    const text = argTextOf(call, key);
    if (text.trim() !== "") return text;
  }
  return "";
};

export interface CallEdit {
  oldText: string;
  newText: string;
}

export function editsOf(call: CallShape): readonly CallEdit[] {
  const list = call.args["edits"];
  if (Array.isArray(list)) {
    const edits: CallEdit[] = [];
    for (const entry of list) {
      if (typeof entry !== "object" || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const oldText = typeof record.oldText === "string" ? record.oldText : "";
      const newText = typeof record.newText === "string" ? record.newText : "";
      if (oldText === "" && newText === "") continue;
      edits.push({ oldText, newText });
    }
    return edits;
  }

  const oldText = argTextOf(call, "oldText");
  const newText = argTextOf(call, "newText");
  return oldText === "" && newText === "" ? [] : [{ oldText, newText }];
}

export const detailTextOf = (call: CallShape, key: string): string => {
  const details = call.details;
  if (typeof details !== "object" || details === null) return "";
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
};
