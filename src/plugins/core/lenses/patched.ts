import { headerLineOf } from "../lib/agent/toolPreview";
import { patchPreviewOf } from "../lib/agent/patchView";
import { counted } from "../lib/agent/toolText";
import { findingFiguresOf, marksOf } from "../lib/lenses/findings";
import { MAX_WRITTEN_LINES } from "../lib/lenses/budgets";
import { detailTextOf, editsOf, type CallEdit } from "../lib/lenses/call";
import type { CallRule, CallShape } from "../lib/lenses/types";
import {
  allOf,
  anyOf,
  CERTAIN,
  namesAFile,
  takesEdits,
} from "../lib/lenses/match";
import { fileLinesOf, keptLinesOf } from "../lib/lenses/text";

const patchOf = (call: CallShape): string => detailTextOf(call, "patch").trim();

const marksOfCall = (call: CallShape) => marksOf(call);

function incomingOf(call: CallShape): CallEdit | null {
  const edits = editsOf(call);
  const last = edits[edits.length - 1];
  return last === undefined
    ? null
    : fileLinesOf(last.newText).length > 0
      ? last
      : fileLinesOf(last.oldText).length > 0
        ? last
        : null;
}

export const patchRule: CallRule = {
  id: "patch-left",
  name: "patch",
  tools: ["*"],

  match: anyOf(
    (call) => (patchOf(call) === "" ? 0 : CERTAIN),
    allOf(namesAFile, takesEdits),
  ),

  read(call) {
    const patch = patchOf(call);
    if (patch !== "") {
      const marks = marksOf(call);
      return {
        statement: "",
        blocks: [
          {
            kind: "patch",
            patch: patchPreviewOf(patch).patch,
            fileHeader: false,
          },
          ...(marks.length === 0
            ? []
            : [{ kind: "findings" as const, path: call.path, marks }]),
        ],
      };
    }

    if (call.phase === "done")
      return {
        statement: "",
        blocks:
          call.output.trim() === ""
            ? []
            : [{ kind: "print", text: call.output }],
      };

    const incoming = incomingOf(call);
    if (incoming === null) return null;

    const text =
      fileLinesOf(incoming.newText).length > 0
        ? incoming.newText
        : incoming.oldText;
    const kept = keptLinesOf(fileLinesOf(text), MAX_WRITTEN_LINES, "tail");
    return {
      statement: "",
      blocks: [{ kind: "quote", text: kept.join("\n"), path: call.path }],
    };
  },

  preview(call) {
    const patch = patchOf(call);

    if (patch !== "")
      return headerLineOf(call.path, [findingFiguresOf(marksOfCall(call))]);

    if (call.phase === "done") return null;

    const edits = editsOf(call);
    if (edits.length === 0) return null;

    return headerLineOf(call.path, [counted(edits.length, "edit")]);
  },
};
