import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

import { toolResult } from "../../core/lib/agent/toolText";
import { githubAnswerOf } from "./answer";
import type { GithubReadInput } from "./api/read/gate";
import type { GithubCall } from "../types";

export async function runRead(
  read: (input: GithubReadInput) => Promise<GithubCall>,
  input: GithubReadInput,
): Promise<AgentToolResult<GithubCall>> {
  const call = await read(input);
  return toolResult(githubAnswerOf(call), call);
}
