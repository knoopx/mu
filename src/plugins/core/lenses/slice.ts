import { headerLineOf } from "../lib/agent/toolPreview";
import { MAX_SLICE_LINES } from "../lib/lenses/budgets";
import type { CallRule, CallShape } from "../lib/lenses/types";
import {
  allOf,
  answeredAPicture,
  anyOf,
  namesAFile,
  takesEdits,
  takesFile,
  unless,
} from "../lib/lenses/match";
import { nothingToRead, stoppedReadingOf } from "./stopped";

const CONTINUATION_NOTICE = /^\[(\d+ more lines|Showing lines|Line \d+ is)/;

function windowOf(call: CallShape): { from: number; limit: number | null } {
  const offset = call.args.offset;
  const limit = call.args.limit;
  return {
    from: typeof offset === "number" && offset > 0 ? Math.floor(offset) : 1,
    limit: typeof limit === "number" && limit > 0 ? Math.floor(limit) : null,
  };
}

function quotedOf(call: CallShape): string[] {
  const lines = call.output.split("\n");
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  while (
    lines.length > 0 &&
    CONTINUATION_NOTICE.test(lines[lines.length - 1].trim())
  )
    lines.pop();
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines;
}

function fromProjectOf(call: CallShape): string[] | null {
  const readFile = call.readFile;
  if (readFile === undefined || call.path.trim() === "") return null;
  const text = readFile(call.path);
  if (text === null) return null;
  const all = text.split("\n");
  const { from, limit } = windowOf(call);
  const start = Math.max(0, from - 1);
  const end = limit === null ? all.length : Math.min(start + limit, all.length);
  if (start >= all.length) return null;
  return all.slice(start, end);
}

function sliceOf(call: CallShape): { lines: string[]; from: number } | null {
  const quoted = quotedOf(call);
  const lines = quoted.length > 0 ? quoted : fromProjectOf(call);
  if (lines === null || lines.length === 0) return null;
  return { lines, from: windowOf(call).from };
}

function paintOf(lines: readonly string[]): string {
  return lines.slice(0, MAX_SLICE_LINES).join("\n");
}

export const sliceRule: CallRule = {
  id: "file-slice",
  name: "file slice",
  tools: ["*"],

  match: allOf(
    namesAFile,
    unless(answeredAPicture),
    unless(anyOf(takesFile, takesEdits)),
  ),

  read(call: CallShape) {
    if (call.phase !== "done") return nothingToRead();

    if (call.status === "error") return stoppedReadingOf(call);

    const slice = sliceOf(call);
    if (slice === null) return null;

    return {
      statement: "",
      blocks: [{ kind: "quote", text: paintOf(slice.lines), path: call.path }],
    };
  },

  preview(call: CallShape) {
    if (call.phase !== "done") return headerLineOf(call.path, []);
    if (call.status !== "ok") return null;
    const slice = sliceOf(call);
    if (slice === null) return null;
    return headerLineOf(call.path, [
      `lines ${String(slice.from)}\u2013${String(slice.from + slice.lines.length - 1)}`,
    ]);
  },
};
