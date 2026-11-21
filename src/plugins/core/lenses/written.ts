import { headerLineOf } from "../lib/agent/toolPreview";
import { MAX_WRITTEN_LINES } from "../lib/lenses/budgets";
import { findingFiguresOf, marksOf } from "../lib/lenses/findings";
import { fileTextOf } from "../lib/lenses/call";
import type { CallRule } from "../lib/lenses/types";
import { allOf, namesAFile, takesFile } from "../lib/lenses/match";
import { fileLinesOf, isMarkdownPath, keptLinesOf } from "../lib/lenses/text";

export const writtenRule: CallRule = {
  id: "file-written",
  name: "file written",
  tools: ["*"],

  match: allOf(namesAFile, takesFile),

  read(call) {
    const lines = fileLinesOf(fileTextOf(call));
    if (lines.length === 0) return null;

    const streaming = call.phase !== "done";
    const kept = keptLinesOf(
      lines,
      MAX_WRITTEN_LINES,
      streaming ? "tail" : "head",
    );

    const marks = marksOf(call);

    return {
      statement: "",
      blocks: [
        isMarkdownPath(call.path)
          ? { kind: "document", text: kept.join("\n"), path: call.path }
          : { kind: "quote", text: kept.join("\n"), path: call.path },

        ...(marks.length === 0
          ? []
          : [{ kind: "findings" as const, path: call.path, marks }]),

        ...(call.status === "error" && call.output.trim() !== ""
          ? [{ kind: "print" as const, text: call.output }]
          : []),
      ],
    };
  },

  preview(call) {
    const lines = fileLinesOf(fileTextOf(call));
    if (lines.length === 0) return null;

    return headerLineOf(call.path, [findingFiguresOf(marksOf(call))]);
  },
};
