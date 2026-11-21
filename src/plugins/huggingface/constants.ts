import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const HF_SEARCH_TOOL = "hf-search";
export const HF_FETCH_TOOL = "hf-fetch";

export const MODEL_TOOLS: readonly string[] = [HF_SEARCH_TOOL, HF_FETCH_TOOL];

export const HF_SITE_ROOT = "https://huggingface.co";
export const HF_API_ROOT = `${HF_SITE_ROOT}/api`;

export const CACHE_NAMESPACE = "mu-huggingface";
export const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export const REQUEST_TIMEOUT_MS = 30_000;

export const DEFAULT_SEARCH_LIMIT = 10;
export const MAX_SEARCH_LIMIT = 25;

export const MAX_ROWS_DRAWN = 12;

export const MAX_FILE_ROWS = 10;
export const MAX_TAG_ROWS = 12;

export const MAX_REPO_CHARS = 100;

export const MAX_TAG_CHARS = 60;

export const AI_TOOLSET: ToolsetRef = {
  name: "ai",
  summary:
    "Compare Hugging Face model repositories by downloads, licence, size and task tags",
};
