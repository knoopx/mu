import { detailRecord } from "./toolDetails";
import type { ToolTranscriptItem } from "./transcriptState";
import type { ToolBandTone } from "../ui/transcriptLayout";

const PLATE_OF_STATED_STATUS: Readonly<Record<string, ToolBandTone>> = {
  "not-found": "warn",
  failed: "failure",
  unsupported: "failure",
};

export const statedStatusOf = (details: unknown): string => {
  const record = detailRecord(details);
  const status = record === null ? undefined : record.status;
  return typeof status === "string" ? status : "";
};

export const answerPlateOf = (item: ToolTranscriptItem): ToolBandTone => {
  if (item.status === "error") return "failure";
  return PLATE_OF_STATED_STATUS[statedStatusOf(item.details)] ?? "answer";
};
