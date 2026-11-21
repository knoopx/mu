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
import { MAX_ROWS_DRAWN, REGISTRY_TOOLS } from "../constants";
import type {
  DetailFigure,
  PackageDetail,
  RegistrySource,
  SearchFigure,
} from "../types";
import { bytesLabel } from "../../core/lib/utils/measures";
import { ownsCommand } from "../../core/lib/agent/toolNames";
import {
  answerPairOf,
  hitRowsOf,
  unansweredViewOf,
} from "../../core/lib/agent/recordView";
import { downloadsLabel } from "./registry/text";

const SOURCES: readonly RegistrySource[] = ["npm", "pypi"];

export interface RegistryToolView {
  status: AnswerStatus;

  kind: "search" | "detail";

  source: RegistrySource;
  search: SearchFigure | null;
  detail: DetailFigure | null;
}

export const isRegistryCommand = (name: string): boolean =>
  ownsCommand(REGISTRY_TOOLS, name);

function sourceOf(value: unknown): RegistrySource {
  return detailWord(value, SOURCES) ?? "npm";
}

function detailOf(value: unknown): PackageDetail | null {
  const raw = detailsAs<PackageDetail>(value);
  if (raw === null) return null;

  return {
    source: sourceOf(raw.source),
    name: detailText(raw.name),
    version: detailText(raw.version),
    latest: detailText(raw.latest),
    summary: detailText(raw.summary),
    license: detailText(raw.license),
    requires: detailText(raw.requires),
    homepage: detailText(raw.homepage),
    repository: detailText(raw.repository),
    documentation: detailText(raw.documentation),
    keywords: detailList<string>(raw.keywords),
    classifiers: detailList<string>(raw.classifiers),
    classifiersOmitted: detailNumber(raw.classifiersOmitted),
    dependencies: detailRows(raw.dependencies, (entry) => {
      const dep = detailsAs<{ name?: unknown; range?: unknown }>(entry);
      if (dep === null) return null;
      return { name: detailText(dep.name), range: detailText(dep.range) };
    }),
    dependenciesOmitted: detailNumber(raw.dependenciesOmitted),
    releases: detailRows(raw.releases, (entry) => {
      const release = detailsAs<{
        version?: unknown;
        publishedAt?: unknown;
        files?: unknown;
        size?: unknown;
      }>(entry);
      if (release === null) return null;
      return {
        version: detailText(release.version),
        publishedAt: detailText(release.publishedAt),
        files: detailText(release.files),
        size: detailNumber(release.size),
      };
    }),
    releaseCount: detailNumber(raw.releaseCount),
    sizeBytes: detailNumber(raw.sizeBytes),
    maintainers: detailList<string>(raw.maintainers),
    publishedAt: detailText(raw.publishedAt),
    updatedAt: detailText(raw.updatedAt),
    readme: detailText(raw.readme),
    readmeTruncated: detailFlag(raw.readmeTruncated, false),
    downloads: detailNumber(raw.downloads),
  };
}

function searchFigureOf(details: unknown): SearchFigure | null {
  return figureOf(
    details,
    ANSWER_STATUSES,
    (figure: SearchFigure) => ({
      source: sourceOf(figure.source),
      query: detailText(figure.query),
      hits: detailRows(figure.hits, (entry) => {
        const hit = detailsAs<{
          name?: unknown;
          version?: unknown;
          description?: unknown;
          publishedAt?: unknown;
          publisher?: unknown;
          score?: unknown;
          url?: unknown;
        }>(entry);
        if (hit === null) return null;
        return {
          name: detailText(hit.name),
          version: detailText(hit.version),
          description: detailText(hit.description),
          publishedAt: detailText(hit.publishedAt),
          publisher: detailText(hit.publisher),
          score: detailNumber(hit.score),
          url: detailText(hit.url),
        };
      }).filter((hit) => hit.name !== ""),
      shown: detailNumber(figure.shown),
      notShown: detailNumber(figure.notShown),
      total: detailNumber(figure.total),
      ...figureTailOf(figure),
    }),
    ["hits"],
  );
}

function detailFigureOf(details: unknown): DetailFigure | null {
  return figureOf(details, ANSWER_STATUSES, (figure: DetailFigure) => ({
    source: sourceOf(figure.source),
    name: detailText(figure.name),
    version: detailText(figure.version),
    detail: detailOf(figure.detail),
    ...figureTailOf(figure),
  }));
}

export function registryViewOf(
  name: string,
  _args: Record<string, unknown> | undefined,
  details: unknown,
  itemStatus: string,
): RegistryToolView | null {
  if (!isRegistryCommand(name)) return null;

  const pair = answerPairOf(
    details,
    itemStatus,
    { search: "search", other: "detail" },
    { search: searchFigureOf, other: detailFigureOf },
  );

  if (pair.found === null)
    return {
      ...unansweredViewOf<AnswerStatus, SearchFigure, DetailFigure>(
        name,
        pair.status,
      ),
      source: "npm",
    };

  return {
    status: pair.status,
    kind: pair.kind,
    source: pair.found.source,
    search: pair.search,
    detail: pair.other,
  };
}

export function registryRowsOf(
  view: RegistryToolView,
  limit: number = MAX_ROWS_DRAWN,
): ToolPaintRow[] {
  if (view.search !== null)
    return hitRowsOf(
      view.search.hits,
      limit,
      (hit) => hit.name,
      (hit) => ({
        secondary: hit.description,
        badge: hit.version,
        trailing: hit.publishedAt === "" ? hit.publisher : hit.publishedAt,
      }),
    );

  const detail = view.detail?.detail;
  if (detail === undefined || detail === null) return [];

  return [
    ...detail.dependencies.slice(0, limit).map((dep) => ({
      key: `dep-${dep.name}`,
      primary: dep.name,
      secondary: "",
      badge: "deps",
      trailing: dep.range,
    })),
    ...detail.releases.slice(0, limit).map((release) => ({
      key: `rel-${release.version}`,
      primary: release.version,
      secondary: release.files,
      badge: "release",
      trailing: release.publishedAt,
    })),
  ];
}

export function registrySectionsOf(
  view: RegistryToolView,
  limit: number = MAX_ROWS_DRAWN,
): ToolPaintSection[] {
  const detail = view.detail?.detail;
  if (detail === undefined || detail === null) return [];

  const sections: ToolPaintSection[] = [];
  const dependencyCount =
    detail.dependencies.length + detail.dependenciesOmitted;
  if (dependencyCount > 0)
    sections.push({
      title: `pulls in ${counted(dependencyCount, "package")}`,
      rows: detail.dependencies.slice(0, limit).map((dep) => ({
        key: `dep-${dep.name}`,
        primary: dep.name,
        secondary: "",
        badge: dep.range,
      })),
    });

  if (detail.releases.length > 0)
    sections.push({
      title: `ships ${counted(detail.releases.length, "recent release")}`,
      rows: detail.releases.slice(0, limit).map((release) => ({
        key: `rel-${release.version}`,
        primary: release.version,
        secondary: release.files,
        badge: bytesLabel(release.size),
        trailing: release.publishedAt,
      })),
    });

  return sections;
}

export function registryChipsOf(
  view: RegistryToolView,
): readonly ToolRowCell[] {
  const detail = view.detail?.detail;
  if (detail === undefined || detail === null) {
    const search = view.search;
    if (search === null) return [];
    return [
      { label: "registry", value: search.source },
      { label: "found", value: String(search.hits.length) },
      ...chipWhen(search.cached, "cached", "yes"),
    ];
  }

  return [
    { label: "registry", value: detail.source },

    ...chip("version", detail.version),
    ...chipWhen(detail.releaseCount > 0, "releases", detail.releaseCount),
    ...chip("downloads", downloadsLabel(detail.downloads)),
    ...chip("size", bytesLabel(detail.sizeBytes)),
  ];
}

export const detailLineOf = (detail: PackageDetail | null): string =>
  detail === null
    ? ""
    : `${detail.name}${detail.version === "" ? "" : `@${detail.version}`}`;
