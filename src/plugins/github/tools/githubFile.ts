import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { GITHUB_FILE_TOOL, GITHUB_TOOL_LABELS } from "../constants";
import { readFile } from "../lib/api/read/file";
import {
  ownerParam,
  pathParam,
  refreshParam,
  refParam,
  repoParam,
} from "../lib/params";
import { runRead } from "../lib/reader";
import type { GithubCall, GithubFileParams } from "../types";
import { FILE_OR_FOLDER, GITHUB_GUIDELINES } from "./guidelines";
import { GITHUB_TOOLSET } from "../constants";

const Parameters = Type.Object({
  owner: ownerParam(),
  repo: repoParam(),
  path: pathParam("file"),
  ref: refParam(),
  refresh: refreshParam(),
});

async function executeGithubFile(
  params: GithubFileParams,
  signal?: AbortSignal,
): Promise<AgentToolResult<GithubCall>> {
  return runRead(readFile, { ...params, signal });
}

export const githubFileTool: PluginTool<typeof Parameters, GithubCall> = {
  name: GITHUB_FILE_TOOL,
  toolsets: [GITHUB_TOOLSET],
  icon: "description",
  label: GITHUB_TOOL_LABELS[GITHUB_FILE_TOOL],
  description:
    "Reads one file from a GitHub repository at a branch, tag or commit. The answer gives " +
    "the file's size and reference, then its text. A file whose content is not text is " +
    "reported as `binary`. The text is capped, and the answer says how much was left out. " +
    "The tool does not change anything.",
  promptSnippet: "Read a file's text out of a GitHub repository at a ref",
  promptGuidelines: [
    ...GITHUB_GUIDELINES,
    FILE_OR_FOLDER,
    "A remote file read this way is not a local one: it cannot be edited, and its path is inside the other project.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params, signal) {
    return executeGithubFile(params, signal);
  },
};
