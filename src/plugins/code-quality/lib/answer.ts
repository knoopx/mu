import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

import { blocks, toolResult } from "../../core/lib/agent/toolText";
import type { QualityToolStatus } from "../types";

export interface QualityAnswer {
  status: QualityToolStatus;
  error: string;
}

export function answerUnlessOk<T extends QualityAnswer>(
  head: string,
  details: T,
  nothingFound: string,
): AgentToolResult<T> | null {
  if (details.status === "ok") return null;
  return toolResult(
    blocks(head, details.error === "" ? nothingFound : details.error),
    details,
  );
}
