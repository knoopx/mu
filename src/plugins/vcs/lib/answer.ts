import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

import { NOT_A_REPO } from "./ops";
import { toolResult } from "../../core/lib/agent/toolText";
import type { VcsToolStatus } from "../types";

interface VcsAnswer {
  status: VcsToolStatus;
  error: string;
}

export type VcsBlank<D> = Omit<D, "status" | "error">;

function answered<D extends VcsAnswer>(
  blank: VcsBlank<D>,
  status: VcsToolStatus,
  text: string,
): AgentToolResult<D> {
  const details = { ...blank, status, error: text } as unknown as D;

  return toolResult(text, details);
}

export const noRepoResult = <D extends VcsAnswer>(
  blank: VcsBlank<D>,
): AgentToolResult<D> => answered(blank, "unsupported", NOT_A_REPO);

export const failedResult = <D extends VcsAnswer>(
  blank: VcsBlank<D>,
  error: string,
): AgentToolResult<D> => answered(blank, "failed", error);

export const missingResult = <D extends VcsAnswer>(
  blank: VcsBlank<D>,
  parameter: string,
): AgentToolResult<D> =>
  failedResult(blank, `missing required parameter: ${parameter}`);

export const unresolvedResult = <D extends VcsAnswer>(
  blank: VcsBlank<D>,
  rev: string,
): AgentToolResult<D> => failedResult(blank, `cannot resolve revision ${rev}`);
