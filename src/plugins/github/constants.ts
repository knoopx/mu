import type { ToolsetRef } from "../core/lib/plugin/toolsets";

import type { GithubKind } from "./types";

export const GITHUB_REPO_TOOL = "github-repo";
export const GITHUB_FILE_TOOL = "github-file";
export const GITHUB_TREE_TOOL = "github-tree";
export const GITHUB_PR_TOOL = "github-pr";
export const GITHUB_ISSUE_TOOL = "github-issue";
export const GITHUB_RELEASE_TOOL = "github-release";
export const GITHUB_COMMIT_TOOL = "github-commit";
export const GITHUB_SEARCH_TOOL = "github-search";
export const GITHUB_USER_TOOL = "github-user";

export const GITHUB_TOOL_NAMES: readonly string[] = [
  GITHUB_REPO_TOOL,
  GITHUB_FILE_TOOL,
  GITHUB_TREE_TOOL,
  GITHUB_PR_TOOL,
  GITHUB_ISSUE_TOOL,
  GITHUB_RELEASE_TOOL,
  GITHUB_COMMIT_TOOL,
  GITHUB_SEARCH_TOOL,
  GITHUB_USER_TOOL,
];

export const GITHUB_TOOL_KINDS: Readonly<Record<string, GithubKind>> = {
  [GITHUB_REPO_TOOL]: "repo",
  [GITHUB_FILE_TOOL]: "file",
  [GITHUB_TREE_TOOL]: "tree",
  [GITHUB_PR_TOOL]: "pr",
  [GITHUB_ISSUE_TOOL]: "issue",
  [GITHUB_RELEASE_TOOL]: "release",
  [GITHUB_COMMIT_TOOL]: "commit",
  [GITHUB_SEARCH_TOOL]: "search",
  [GITHUB_USER_TOOL]: "user",
};

export const GITHUB_TOOL_LABELS: Record<string, string> = {
  [GITHUB_REPO_TOOL]: "GitHub repo",
  [GITHUB_FILE_TOOL]: "GitHub file",
  [GITHUB_TREE_TOOL]: "GitHub folder",
  [GITHUB_PR_TOOL]: "GitHub pull request",
  [GITHUB_ISSUE_TOOL]: "GitHub issue",
  [GITHUB_RELEASE_TOOL]: "GitHub release",
  [GITHUB_COMMIT_TOOL]: "GitHub commit",
  [GITHUB_SEARCH_TOOL]: "GitHub search",
  [GITHUB_USER_TOOL]: "GitHub profile",
};

export const API_ROOT = "https://api.github.com";
export const RAW_ROOT = "https://raw.githubusercontent.com";

export const API_VERSION = "2022-11-28";

export const CLIENT_NAME = "mu";

export const REQUEST_TIMEOUT_MS = 20_000;

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_SEARCH_LIMIT = 20;
export const MAX_SEARCH_LIMIT = 50;

export const MAX_TREE_ROWS = 200;
export const DEFAULT_RELEASE_LIMIT = 10;
export const MAX_RELEASE_LIMIT = 30;

export const DEFAULT_COMMENT_LIMIT = 20;
export const MAX_COMMENT_LIMIT = 50;
export const MAX_PR_FILES = 50;
export const MAX_COMMIT_FILES = 100;

export const MAX_FILE_CHARS = 20_000;
export const MAX_BODY_CHARS = 4_000;

export const MAX_ROW_TEXT = 200;

export const SHORT_SHA = 12;

export const SEARCH_KINDS = [
  "repositories",
  "code",
  "issues",
  "commits",
  "users",
] as const;

export const AUTH_ONLY_SEARCH_KINDS: readonly string[] = ["code", "commits"];

export const GITHUB_TOOLSET: ToolsetRef = {
  name: "github",
  summary:
    "Read the files, pull requests, issues, commits and releases of a GitHub repository that is not this folder",
};
