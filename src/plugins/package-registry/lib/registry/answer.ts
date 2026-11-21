import { blocks, clipText, tableOf } from "../../../core/lib/agent/toolText";
import { nothingAnswerOf } from "../../../core/lib/agent/recordView";
import {
  MAX_DEPENDENCY_ROWS,
  MAX_README_CHARS,
  MAX_RELEASE_ROWS,
} from "../../constants";
import type { DetailFigure, SearchFigure } from "../../types";
import { ageLabel, bytesLabel } from "../../../core/lib/utils/measures";
import { downloadsLabel } from "./text";

function searchRowsOf(figure: SearchFigure): Record<string, string>[] {
  return figure.hits.map((hit) => ({
    package: hit.name,
    version: hit.version,
    published: hit.publishedAt,
    publisher: hit.publisher,
    description: clipText(hit.description, 90),
  }));
}

function rankNoteOf(figure: SearchFigure): string {
  if (figure.source === "npm")
    return "the order is the registry's own ranking (quality, popularity, maintenance), not a review of the package";
  return "the order is PyPI's search page; the page is the only search it offers";
}

const EMPTY_NOTE =
  "no package matched — a registry search is keyword-shaped, so try one word, or the exact name";

export function searchAnswerOf(figure: SearchFigure): string {
  const nothing = nothingAnswerOf(figure, figure.hits, EMPTY_NOTE);
  if (nothing !== "") return nothing;

  return blocks(tableOf(searchRowsOf(figure)), rankNoteOf(figure));
}

function dependencyRowsOf(figure: DetailFigure): Record<string, string>[] {
  const detail = figure.detail;
  if (detail === null) return [];
  return detail.dependencies.slice(0, MAX_DEPENDENCY_ROWS).map((dep) => ({
    dependency: dep.name,
    range: dep.range,
  }));
}

function releaseRowsOf(figure: DetailFigure): Record<string, string>[] {
  const detail = figure.detail;
  if (detail === null) return [];
  return detail.releases.slice(0, MAX_RELEASE_ROWS).map((release) => ({
    version: release.version,
    published: release.publishedAt,
    ships: release.files,
    size: bytesLabel(release.size),
  }));
}

function linkRowsOf(figure: DetailFigure): Record<string, string>[] {
  const detail = figure.detail;
  if (detail === null) return [];
  return [
    { label: "homepage", value: detail.homepage },
    { label: "repository", value: detail.repository },
    { label: "docs", value: detail.documentation },
  ].filter((row) => row.value !== "");
}

function readmeBlockOf(figure: DetailFigure): string {
  const detail = figure.detail;
  if (detail === null || detail.readme === "") return "";

  const cut = detail.readmeTruncated
    ? `… README cut at ${String(MAX_README_CHARS)} characters — the page holds the whole of it`
    : "";
  return blocks("## What the project says about itself", detail.readme, cut);
}

export function detailAnswerOf(figure: DetailFigure): string {
  if (figure.status !== "ok") return blocks("", figure.error);

  const dependencies = dependencyRowsOf(figure);
  const releases = releaseRowsOf(figure);
  const detail = figure.detail;

  return blocks(
    detail?.summary ?? "",
    linkRowsOf(figure).length === 0 ? "" : tableOf(linkRowsOf(figure)),
    dependencies.length === 0
      ? ""
      : blocks("runtime dependencies", tableOf(dependencies)),
    releases.length === 0 ? "" : blocks("releases", tableOf(releases)),
    readmeBlockOf(figure),
  );
}

export const nameHintOf = (source: "npm" | "pypi"): string =>
  source === "npm"
    ? "an npm package is `name` or `@scope/name` — no spaces, no path"
    : "a PyPI project is one name, and PyPI folds `-`, `_` and `.` to the same thing";
