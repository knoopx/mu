import {
  HF_API_ROOT,
  HF_SITE_ROOT,
  MAX_REPO_CHARS,
  MAX_TAG_CHARS,
} from "../constants";
import type { ModelSort } from "../types";

export interface RepoRef {
  name: string;
  error: string;
}

const SORTS: Record<ModelSort, string> = {
  downloads: "downloads",
  likes: "likes",
  trending: "trendingScore",
  created: "createdAt",
  modified: "lastModified",
};

export const isModelSort = (value: unknown): value is ModelSort =>
  typeof value === "string" && Object.hasOwn(SORTS, value);

export function repoRefOf(raw: string): RepoRef {
  let trimmed = raw.trim();
  if (trimmed === "")
    return { name: "", error: "missing required parameter: model" };

  if (/^https?:\/\//i.test(trimmed)) {
    const withoutHost = trimmed.replace(
      /^https?:\/\/(www\.)?huggingface\.co\//i,
      "",
    );
    if (withoutHost === trimmed)
      return {
        name: trimmed,
        error: `that is not a hugging face model id: “${trimmed}” is a page on another host`,
      };
    trimmed = withoutHost.replace(/\/(blob|resolve|tree|discussions)\/.*$/, "");
  }

  trimmed = trimmed.replace(/^\/+/, "").replace(/\/+$/, "");

  if (trimmed.length > MAX_REPO_CHARS)
    return {
      name: trimmed,
      error: `that is not a model id: ${String(trimmed.length)} characters, past the ${String(MAX_REPO_CHARS)} an id may be`,
    };
  if (/\s/.test(trimmed))
    return {
      name: trimmed,
      error: `that is not a model id: “${trimmed}” has a space in it`,
    };
  if (trimmed.includes(".."))
    return {
      name: trimmed,
      error: `that is not a model id: “${trimmed}” walks a path`,
    };
  if (trimmed.split("/").length > 2)
    return {
      name: trimmed,
      error: `that is not a model id: “${trimmed}” has more than one slash — a repo is \`owner/name\``,
    };
  if (trimmed.split("/").some((part) => part === ""))
    return { name: trimmed, error: "that is not a model id" };

  return { name: trimmed, error: "" };
}

const segment = (name: string): string => encodeURIComponent(name);

export const tagOf = (raw: string | undefined): string =>
  (raw ?? "").trim().toLowerCase().slice(0, MAX_TAG_CHARS);

export const hfSearchUrl = (
  query: string,
  limit: number,
  sort: ModelSort,
  tag: string,
): string => {
  const params = new URLSearchParams({
    search: query,
    limit: String(limit),
    sort: SORTS[sort],
    direction: "-1",
    full: "true",
  });
  if (tag !== "") params.set("filter", tag);
  return `${HF_API_ROOT}/models?${params.toString()}`;
};

export const hfModelUrl = (repo: string): string =>
  `${HF_API_ROOT}/models/${repo
    .split("/")
    .map((part) => segment(part))
    .join("/")}?blobs=true`;

export const modelPageUrl = (repo: string): string => `${HF_SITE_ROOT}/${repo}`;
