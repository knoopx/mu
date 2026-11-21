import { commandTextOf } from "../agent/toolInput";
import type { ToolTranscriptItem } from "../agent/transcriptState";

export type OutputMode = "code" | "markdown";

export const MAX_OUTPUT_LINES = 40;

export function outputModeFor(item: ToolTranscriptItem): OutputMode {
  return commandTextOf(item.args) === "" ? "markdown" : "code";
}

export type OutputKeep = "head" | "tail";

export function plainOutputOf(
  output: string,
  max: number = MAX_OUTPUT_LINES,
  keep: OutputKeep = "tail",
): string {
  const lines = output.split("\n");
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  if (lines.length <= max) return lines.join("\n");

  return (keep === "head" ? lines.slice(0, max) : lines.slice(-max)).join("\n");
}
