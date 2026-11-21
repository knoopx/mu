import {
  blocks,
  clipText,
  counted,
  partsLine,
  tableOf,
} from "../../core/lib/agent/toolText";
import { nothingAnswerOf } from "../../core/lib/agent/recordView";
import { MAX_FILE_ROWS } from "../constants";
import type { DetailFigure, ModelDetail, SearchFigure } from "../types";
import {
  ageLabel,
  bytesLabel,
  countLabel,
} from "../../core/lib/utils/measures";
import { parametersLabel } from "./text";

const SOURCE = "hugging face";

const SORT_WORDS: Record<string, string> = {
  downloads: "downloads",
  likes: "likes",
  trending: "trending this week",
  created: "when it was uploaded",
  modified: "when it last changed",
};

function searchRowsOf(figure: SearchFigure): Record<string, string | number>[] {
  return figure.hits.map((hit) => ({
    model: hit.name,
    downloads: countLabel(hit.downloads),
    likes: String(hit.likes),
    task: hit.pipeline,
    weights: hit.library,
    ...(hit.tags.length === 0 ? {} : { tags: hit.tags.join(" ") }),
    uploaded: hit.createdAt,
    ...(hit.gated ? { gated: "yes" } : {}),
  }));
}

const EMPTY_NOTE =
  "no model matched — the hub's search is keyword-shaped, so try the family name alone, or filter by tag (`gguf`, `text-generation`, `safetensors`)";

export function searchAnswerOf(figure: SearchFigure): string {
  const nothing = nothingAnswerOf(figure, figure.hits, EMPTY_NOTE);
  if (nothing !== "") return nothing;

  return blocks(
    tableOf(searchRowsOf(figure)),
    "the order is the hub's own sort; a model with more downloads is more popular, not a better fit for the hardware in front of you",
  );
}

function weightsPhraseOf(detail: ModelDetail): string {
  if (detail.weightBytes <= 0) return "";
  if (detail.largestVariantBytes <= 0)
    return `${bytesLabel(detail.weightBytes)} of weights`;
  return (
    `${bytesLabel(detail.weightBytes)}–${bytesLabel(detail.largestVariantBytes)} of weights` +
    " (smallest to largest quant)"
  );
}

function detailFiguresOf(figure: DetailFigure): string {
  const detail = figure.detail;
  if (detail === null) return "";

  return partsLine(
    parametersLabel(detail.parameters),
    weightsPhraseOf(detail),
    detail.contextLength <= 0 ? "" : `${String(detail.contextLength)} context`,
    detail.architecture === "" ? "" : detail.architecture,
    countLabel(detail.downloads) === ""
      ? ""
      : `${countLabel(detail.downloads)} downloads`,
    detail.likes === 0 ? "" : `${String(detail.likes)} likes`,
    detail.updatedAt === ""
      ? ""
      : `updated ${detail.updatedAt}${ageLabel(detail.updatedAt) === "" ? "" : ` (${ageLabel(detail.updatedAt)})`}`,
  );
}

function variantRowsOf(figure: DetailFigure): Record<string, string>[] {
  const detail = figure.detail;
  if (detail === null || detail.variants.length === 0) return [];
  return detail.variants.map((variant) => ({
    quant: variant.label,
    size: bytesLabel(variant.size),
    ...(variant.shards > 1 ? { shards: String(variant.shards) } : {}),
  }));
}

function fileRowsOf(figure: DetailFigure): Record<string, string>[] {
  const detail = figure.detail;
  if (detail === null) return [];
  return detail.files.slice(0, MAX_FILE_ROWS).map((file) => ({
    file: file.name,
    size: bytesLabel(file.size),
  }));
}

function contextLinesOf(figure: DetailFigure): string[] {
  const detail = figure.detail;
  if (detail === null) return [];

  return [
    detail.baseModels.length === 0
      ? ""
      : `finetuned or quantised from: ${detail.baseModels.slice(0, 4).join(", ")}`,
    detail.languages.length === 0
      ? ""
      : `languages: ${detail.languages.slice(0, 8).join(", ")}`,
    detail.datasets.length === 0
      ? ""
      : `trained on: ${detail.datasets.slice(0, 4).join(", ")}${detail.datasets.length > 4 ? ` (+${String(detail.datasets.length - 4)})` : ""}`,
    detail.papers.length === 0
      ? ""
      : `papers: ${detail.papers.slice(0, 4).join(", ")}`,
    detail.spaces === 0
      ? ""
      : `${String(detail.spaces)} demo space${detail.spaces === 1 ? "" : "s"} built on it`,
    detail.tags.length === 0
      ? ""
      : `tags: ${detail.tags.join(" ")}${detail.tagsOmitted > 0 ? ` (+${String(detail.tagsOmitted)})` : ""}`,
  ];
}

function gateNoteOf(figure: DetailFigure): string {
  const detail = figure.detail;
  if (detail === null) return "";
  if (detail.private)
    return "this repo is private: a token with read access is needed to fetch it";
  if (detail.gated === "") return "";
  return `gated (${detail.gated}): accept the terms on ${detail.url} before fetching, or the download will fail`;
}

export function detailAnswerOf(figure: DetailFigure): string {
  if (figure.status !== "ok") return blocks("", figure.error);

  const detail = figure.detail;
  const variants = variantRowsOf(figure);

  const files = fileRowsOf(figure).slice(
    0,
    variants.length === 0 ? MAX_FILE_ROWS : 4,
  );
  const filesOmitted = Math.max(0, (detail?.weightCount ?? 0) - files.length);

  return blocks(
    detailFiguresOf(figure),
    gateNoteOf(figure),
    variants.length === 0
      ? ""
      : blocks(
          partsLine(
            counted(detail?.variants.length ?? 0, "quantisation"),
            "biggest first — the bytes are what you download",
          ),
          tableOf(variants),
        ),
    variants.length === 0 && files.length === 0
      ? ""
      : blocks(
          variants.length === 0
            ? ""
            : partsLine(
                counted(detail?.weightCount ?? 0, "weight file"),
                `${String(detail?.fileCount ?? 0)} files in the repo`,
              ),
          tableOf(files),
        ),
    contextLinesOf(figure)
      .filter((line) => line !== "")
      .join("\n"),
    detail?.url ?? "",
  );
}
