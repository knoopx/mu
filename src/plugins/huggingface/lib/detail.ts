import { MAX_FILE_ROWS, MAX_TAG_ROWS } from "../constants";
import { readJson } from "./http";
import { keptTags, tagValues } from "./tags";
import { dateOf } from "../../core/lib/utils/measures";
import { payloadText } from "../../core/lib/net/payload";
import { refusalOf } from "../../core/lib/net/sourceRead";
import { hfModelUrl, modelPageUrl } from "./urls";
import type {
  DetailFigure,
  ModelDetail,
  ModelFile,
  ModelVariant,
} from "../types";

interface HfSibling {
  rfilename?: string;
  size?: number;
}

interface HfPayload {
  id?: string;
  modelId?: string;
  author?: string;
  pipeline_tag?: string;
  library_name?: string;
  tags?: string[];
  downloads?: number;
  likes?: number;
  gated?: boolean | string;
  disabled?: boolean | string;
  private?: boolean;
  lastModified?: string;
  createdAt?: string;
  cardData?: {
    license?: string | string[] | { value?: string };
    language?: string | string[];
    base_model?: string | string[];
    dataset?: string | string[];
  };
  config?: { architectures?: string[]; model_type?: string };
  gguf?: {
    total?: number;
    architecture?: string;
    context_length?: number;
    totalFileSize?: number;
  };
  safetensors?: { total?: number };
  siblings?: HfSibling[];
  spaces?: unknown[];
  usedStorage?: number;
}

export interface DetailInput {
  signal?: AbortSignal;
  load?: Parameters<typeof readJson>[0]["load"];
}

const WEIGHT = /\.(gguf|safetensors|bin|msgpack|h5|onnx)$/i;

function listValue(
  value: string | string[] | { value?: string } | undefined,
): string[] {
  if (typeof value === "string")
    return value.trim() === "" ? [] : [value.trim()];
  if (Array.isArray(value))
    return value.filter(
      (entry): entry is string =>
        typeof entry === "string" && entry.trim() !== "",
    );
  const single = payloadText(value?.value);
  return single === "" ? [] : [single];
}

const countOf = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.round(value))
    : 0;

function tagsOf(tags: string[]): { tags: string[]; omitted: number } {
  const kept = keptTags(tags, Number.MAX_SAFE_INTEGER);
  return {
    tags: kept.slice(0, MAX_TAG_ROWS),
    omitted: Math.max(0, kept.length - MAX_TAG_ROWS),
  };
}

const SHARD = /-\d{3,5}-of-\d{3,5}$/;

const VARIANT = /[._-]((?:iq|int|q)\d{1,2}(?:_[a-z0-9]+)+|f16|fp16|bf16|f32)$/i;

export function variantLabelOf(file: string): string {
  const stem = file.replace(/\.[A-Za-z0-9]+$/, "").replace(SHARD, "");
  const match = VARIANT.exec(stem);
  return match?.[1]?.toUpperCase() ?? "";
}

function variantsOf(weights: ModelFile[]): ModelVariant[] {
  const byLabel = new Map<string, ModelVariant>();
  for (const file of weights) {
    if (file.name.startsWith("mmproj")) continue;
    const label = variantLabelOf(file.name);
    if (label === "") continue;
    const seen = byLabel.get(label);
    if (seen === undefined)
      byLabel.set(label, { label, size: file.size, shards: 1 });
    else {
      seen.size += file.size;
      seen.shards += 1;
    }
  }
  return [...byLabel.values()].sort((a, b) => b.size - a.size);
}

function filesOf(siblings: HfSibling[] | undefined): {
  files: ModelFile[];
  count: number;
  weightCount: number;
  omitted: number;
  weights: ModelFile[];
} {
  const all = Array.isArray(siblings) ? siblings : [];
  const weights = all
    .filter(
      (entry) =>
        typeof entry?.rfilename === "string" && WEIGHT.test(entry.rfilename),
    )
    .map((entry) => ({
      name: String(entry.rfilename),
      size: countOf(entry.size),
    }))
    .sort((a, b) => b.size - a.size);

  return {
    files: weights.slice(0, MAX_FILE_ROWS),
    count: all.length,
    weightCount: weights.length,
    omitted: Math.max(0, weights.length - MAX_FILE_ROWS),
    weights,
  };
}

function gatedOf(payload: HfPayload): string {
  if (typeof payload.gated === "string") return payload.gated;
  return payload.gated === true ? "manual" : "";
}

function parametersOf(payload: HfPayload): number {
  return (
    countOf(payload.safetensors?.total) || countOf(payload.gguf?.total) || -1
  );
}

function weightBytesOf(
  payload: HfPayload,
  weights: ModelFile[],
  variants: ModelVariant[],
): { bytes: number; largest: number } {
  const smallest =
    variants.length === 0 ? 0 : variants[variants.length - 1].size;
  const largest = variants.length > 1 ? variants[0].size : 0;
  return {
    bytes:
      smallest ||
      countOf(payload.gguf?.totalFileSize) ||
      weights.reduce((sum, file) => sum + file.size, 0),
    largest,
  };
}

function architectureOf(payload: HfPayload): string {
  return (
    payloadText(payload.gguf?.architecture) ||
    payloadText(payload.config?.model_type) ||
    (payload.config?.architectures ?? [])[0] ||
    ""
  );
}

function licenseOf(payload: HfPayload, tags: string[]): string {
  return (
    listValue(payload.cardData?.license)[0] ??
    tagValues(tags, "license:")[0] ??
    ""
  );
}

function uniqueValues(values: readonly string[]): string[] {
  return values.filter(
    (value, at, all) => value !== "" && all.indexOf(value) === at,
  );
}

function baseModelsOf(payload: HfPayload, tags: string[]): string[] {
  const named = [
    ...listValue(payload.cardData?.base_model),
    ...tagValues(tags, "base_model:"),
  ].filter((value) => !value.includes(":"));
  return uniqueValues(named);
}

function datasetsOf(payload: HfPayload, tags: string[]): string[] {
  return uniqueValues([
    ...listValue(payload.cardData?.dataset),
    ...tagValues(tags, "dataset:"),
  ]);
}

export function detailOf(payload: HfPayload): ModelDetail {
  const name = payloadText(payload.modelId) || payloadText(payload.id);
  const tags = Array.isArray(payload.tags) ? payload.tags : [];
  const { files, count, weightCount, omitted, weights } = filesOf(
    payload.siblings,
  );
  const variants = variantsOf(weights);
  const bytes = weightBytesOf(payload, weights, variants);
  const tagTags = tagsOf(tags);

  return {
    name,
    author: payloadText(payload.author) || name.split("/")[0] || "",
    pipeline: payloadText(payload.pipeline_tag),
    library: payloadText(payload.library_name),
    license: licenseOf(payload, tags),
    gated: gatedOf(payload),
    private: payload.private === true,
    downloads: countOf(payload.downloads),
    likes: countOf(payload.likes),
    parameters: parametersOf(payload),
    weightBytes: bytes.bytes,
    largestVariantBytes: bytes.largest,
    storageBytes: countOf(payload.usedStorage),
    architecture: architectureOf(payload),
    contextLength: countOf(payload.gguf?.context_length),
    variants: variants.slice(0, MAX_FILE_ROWS),
    variantsOmitted: Math.max(0, variants.length - MAX_FILE_ROWS),
    files,
    weightCount,
    fileCount: count,
    filesOmitted: omitted,
    tags: tagTags.tags,
    tagsOmitted: tagTags.omitted,
    languages: listValue(payload.cardData?.language),
    baseModels: baseModelsOf(payload, tags),
    datasets: datasetsOf(payload, tags),
    papers: tagValues(tags, "arxiv:"),
    spaces: Array.isArray(payload.spaces) ? payload.spaces.length : 0,
    createdAt: dateOf(payload.createdAt),
    updatedAt: dateOf(payload.lastModified),
    url: modelPageUrl(name),
  };
}

export async function readModel({
  repo,
  signal,
  load,
}: { repo: string } & DetailInput): Promise<DetailFigure> {
  const read = await readJson<HfPayload>({
    url: hfModelUrl(repo),
    signal,
    load,
  });

  if (read.status !== "ok")
    return {
      name: repo,
      detail: null,
      ...refusalOf(
        read,
        `hugging face has no model named ${repo} — find the id with hf-search`,
      ),
    };

  const detail = detailOf(read.value ?? {});
  if (detail.name === "")
    return {
      status: "failed",
      name: repo,
      detail: null,
      error: "the hub answered a record with no model id in it",
      elapsedMs: read.elapsedMs,
      cached: read.cached,
    };

  return {
    status: "ok",
    name: detail.name,
    detail,
    error: "",
    elapsedMs: read.elapsedMs,
    cached: read.cached,
  };
}
