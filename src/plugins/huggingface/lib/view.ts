import {
  detailFlag,
  detailList,
  detailNumber,
  detailRows,
  detailText,
  detailWord,
  detailsAs,
  figureOf,
  figureTailOf,
  ANSWER_STATUSES,
  type AnswerStatus,
} from "../../core/lib/agent/toolDetails";
import { counted } from "../../core/lib/agent/toolText";
import {
  chip,
  chipWhen,
  type ToolPaintRow,
  type ToolPaintSection,
  type ToolRowCell,
} from "../../core/lib/ui/toolRowPaint";
import { MAX_ROWS_DRAWN, MODEL_TOOLS } from "../constants";
import type {
  DetailFigure,
  ModelDetail,
  ModelFile,
  ModelVariant,
  SearchFigure,
} from "../types";
import { bytesLabel, countLabel } from "../../core/lib/utils/measures";
import { ownsCommand } from "../../core/lib/agent/toolNames";
import {
  answerPairOf,
  hitRowsOf,
  unansweredViewOf,
} from "../../core/lib/agent/recordView";
import { parametersLabel } from "./text";

const SORTS = [
  "downloads",
  "likes",
  "trending",
  "created",
  "modified",
] as const;

export interface HubToolView {
  status: AnswerStatus;

  kind: "search" | "detail";

  search: SearchFigure | null;
  detail: DetailFigure | null;
}

export const isHubCommand = (name: string): boolean => ownsCommand(MODEL_TOOLS, name);

function detailOf(value: unknown): ModelDetail | null {
  const raw = detailsAs<ModelDetail>(value);
  if (raw === null) return null;

  return {
    name: detailText(raw.name),
    author: detailText(raw.author),
    pipeline: detailText(raw.pipeline),
    library: detailText(raw.library),
    license: detailText(raw.license),
    gated: detailText(raw.gated),
    private: detailFlag(raw.private, false),
    downloads: detailNumber(raw.downloads),
    likes: detailNumber(raw.likes),
    parameters: detailNumber(raw.parameters),
    weightBytes: detailNumber(raw.weightBytes),
    largestVariantBytes: detailNumber(raw.largestVariantBytes),
    storageBytes: detailNumber(raw.storageBytes),
    architecture: detailText(raw.architecture),
    contextLength: detailNumber(raw.contextLength),
    variants: detailRows(raw.variants, (entry) => {
      const variant = detailsAs<{
        label?: unknown;
        size?: unknown;
        shards?: unknown;
      }>(entry);
      if (variant === null) return null;
      return {
        label: detailText(variant.label),
        size: detailNumber(variant.size),
        shards: detailNumber(variant.shards),
      };
    }).filter((variant) => variant.label !== ""),
    variantsOmitted: detailNumber(raw.variantsOmitted),
    files: detailRows(raw.files, (entry) => {
      const file = detailsAs<{ name?: unknown; size?: unknown }>(entry);
      if (file === null) return null;
      return { name: detailText(file.name), size: detailNumber(file.size) };
    }).filter((file) => file.name !== ""),
    weightCount: detailNumber(raw.weightCount),
    fileCount: detailNumber(raw.fileCount),
    filesOmitted: detailNumber(raw.filesOmitted),
    tags: detailList<string>(raw.tags),
    tagsOmitted: detailNumber(raw.tagsOmitted),
    languages: detailList<string>(raw.languages),
    baseModels: detailList<string>(raw.baseModels),
    datasets: detailList<string>(raw.datasets),
    papers: detailList<string>(raw.papers),
    spaces: detailNumber(raw.spaces),
    createdAt: detailText(raw.createdAt),
    updatedAt: detailText(raw.updatedAt),
    url: detailText(raw.url),
  };
}

function searchFigureOf(details: unknown): SearchFigure | null {
  return figureOf(
    details,
    ANSWER_STATUSES,
    (figure: SearchFigure) => ({
      query: detailText(figure.query),
      sort: detailWord(figure.sort, SORTS) ?? "downloads",
      tag: detailText(figure.tag),
      hits: detailRows(figure.hits, (entry) => {
        const hit = detailsAs<{
          name?: unknown;
          author?: unknown;
          downloads?: unknown;
          likes?: unknown;
          pipeline?: unknown;
          library?: unknown;
          tags?: unknown;
          createdAt?: unknown;
          gated?: unknown;
          url?: unknown;
        }>(entry);
        if (hit === null) return null;
        return {
          name: detailText(hit.name),
          author: detailText(hit.author),
          downloads: detailNumber(hit.downloads),
          likes: detailNumber(hit.likes),
          pipeline: detailText(hit.pipeline),
          library: detailText(hit.library),
          tags: detailList<string>(hit.tags),
          createdAt: detailText(hit.createdAt),
          gated: detailFlag(hit.gated, false),
          url: detailText(hit.url),
        };
      }).filter((hit) => hit.name !== ""),
      notShown: detailNumber(figure.notShown),
      ...figureTailOf(figure),
    }),
    ["hits"],
  );
}

function detailFigureOf(details: unknown): DetailFigure | null {
  return figureOf(details, ANSWER_STATUSES, (figure: DetailFigure) => ({
    name: detailText(figure.name),
    detail: detailOf(figure.detail),
    ...figureTailOf(figure),
  }));
}

export function hubViewOf(
  name: string,
  _args: Record<string, unknown> | undefined,
  details: unknown,
  itemStatus: string,
): HubToolView | null {
  if (!isHubCommand(name)) return null;

  const pair = answerPairOf(
    details,
    itemStatus,
    { search: "search", other: "detail" },
    { search: searchFigureOf, other: detailFigureOf },
  );

  if (pair.found === null)
    return unansweredViewOf<AnswerStatus, SearchFigure, DetailFigure>(
      name,
      pair.status,
    );

  return {
    status: pair.status,
    kind: pair.kind,
    search: pair.search,
    detail: pair.other,
  };
}

const variantRows = (
  variants: readonly ModelVariant[],
  limit: number,
): ToolPaintRow[] =>
  variants.slice(0, limit).map((variant) => {
    const [format, ...rest] = variant.label.split(" · ");
    const weights = rest.length > 0 ? rest.join(" · ") : variant.label;
    return {
      key: `quant-${variant.label}`,
      primary: weights,
      secondary:
        variant.shards > 1
          ? `${format} · ${String(variant.shards)} shards`
          : format,
      badge: bytesLabel(variant.size),
    };
  });

const fileRows = (files: readonly ModelFile[], limit: number): ToolPaintRow[] =>
  files.slice(0, limit).map((file) => ({
    key: `file-${file.name}`,
    primary: file.name,
    secondary: "",
    badge: bytesLabel(file.size),
  }));

export function hubRowsOf(
  view: HubToolView,
  limit: number = MAX_ROWS_DRAWN,
): ToolPaintRow[] {
  if (view.search !== null)
    return hitRowsOf(
      view.search.hits,
      limit,
      (hit) => hit.name,
      (hit) => ({
        secondary: hit.tags.join(" "),
        badge: countLabel(hit.downloads),
        trailing: hit.gated ? "gated" : String(hit.likes),
      }),
    );

  return [];
}

export function hubSectionsOf(
  view: HubToolView,
  limit: number = MAX_ROWS_DRAWN,
): ToolPaintSection[] {
  const detail = view.detail?.detail;
  if (detail === undefined || detail === null) return [];

  const sections: ToolPaintSection[] = [];

  if (detail.variants.length > 0)
    sections.push({
      title: counted(detail.variants.length, "quantisation"),
      rows: variantRows(detail.variants, limit),
    });

  if (detail.files.length > 0)
    sections.push({
      title: `${counted(detail.fileCount, "file")} in the repo`,
      rows: fileRows(detail.files, limit),
    });

  return sections;
}

export function hubChipsOf(view: HubToolView): readonly ToolRowCell[] {
  const detail = view.detail?.detail;
  if (detail === undefined || detail === null) {
    const search = view.search;
    if (search === null) return [];
    return [
      { label: "hub", value: "hf" },
      { label: "found", value: String(search.hits.length) },
      ...chip("tag", search.tag),
      ...chipWhen(search.cached, "cached", "yes"),
    ];
  }

  return [
    { label: "hub", value: "hf" },

    ...chip("params", parametersLabel(detail.parameters)),
    ...chip("weights", weightsCellOf(detail)),
    ...chipWhen(detail.variants.length > 0, "quants", detail.variants.length),
    ...chipWhen(detail.contextLength > 0, "context", detail.contextLength),
    ...chip("license", detail.license),
  ];
}

function weightsCellOf(detail: ModelDetail): string {
  const bytes = bytesLabel(detail.weightBytes);
  return detail.largestVariantBytes > 0 ? `${bytes} min` : bytes;
}

export const detailLineOf = (detail: ModelDetail | null): string =>
  detail === null ? "" : detail.name;
