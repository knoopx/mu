import type { ToolTranscriptItem } from "../agent/transcriptState";
import { NO_PREVIEW } from "../plugin/manifest";

export const CODEMODE_COMMAND = "codemode";

export const MAX_SCRIPT_LINES = 12;

export function codemodeScriptOf(item: ToolTranscriptItem): string {
  const code = item.args?.code;
  return typeof code === "string" ? code : "";
}

export const codemodePreviewOf = (): typeof NO_PREVIEW => NO_PREVIEW;
