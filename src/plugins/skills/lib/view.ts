import {
  errorLineOf,
  headerLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";
import { partsLine } from "../../core/lib/agent/toolText";
import {
  detailFlag,
  detailNumber,
  detailRows,
  detailStrings,
  detailText,
  detailWord,
  figureOf,
} from "../../core/lib/agent/toolDetails";
import {
  chip,
  chipWhen,
  type ToolPaintRow,
  type ToolRowCell,
} from "../../core/lib/ui/toolRowPaint";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import {
  ANSWER_ROWS,
  SKILLS_FORGET_TOOL,
  SKILLS_GRAPH_TOOL,
  SKILLS_LIST_TOOL,
  SKILLS_READ_TOOL,
  SKILLS_SEARCH_TOOL,
  SKILLS_WRITE_TOOL,
} from "../constants";
import type { SkillFigureEdge, SkillFigurePage, SkillsFigure } from "../types";

const STATUSES: readonly SkillsFigure["status"][] = [
  "ok",
  "no-results",
  "not-found",
  "conflict",
  "rejected",
];

const KINDS: readonly SkillsFigure["kind"][] = [
  "list",
  "search",
  "read",
  "write",
  "forget",
  "graph",
];

const ORIGINS: readonly SkillFigurePage["origin"][] = ["build", "written"];

const TIE_KINDS: readonly SkillFigureEdge["kind"][] = ["declared", "mention"];

function pageOfDetails(value: unknown): SkillFigurePage | null {
  if (typeof value !== "object" || value === null) return null;
  const page = value as Record<string, unknown>;
  const name = detailText(page.name).trim();
  if (name === "") return null;

  return {
    name,
    description: detailText(page.description),
    origin: detailWord(page.origin, ORIGINS, "written") ?? "written",
    plugin: detailText(page.plugin),
    reason: detailText(page.reason),
    related: detailStrings(page.related),
    snippet: detailText(page.snippet),
    version: detailNumber(page.version),
  };
}

function edgeOfDetails(value: unknown): SkillFigureEdge | null {
  if (typeof value !== "object" || value === null) return null;
  const edge = value as Record<string, unknown>;
  const from = detailText(edge.from).trim();
  const to = detailText(edge.to).trim();
  if (from === "" || to === "") return null;

  return {
    from,
    to,
    kind: detailWord(edge.kind, TIE_KINDS, "declared") ?? "declared",
    dangling: detailFlag(edge.dangling, false),
  };
}

export function skillsFigureOf(details: unknown): SkillsFigure | null {
  return figureOf(
    details,
    STATUSES,
    (figure: SkillsFigure) => ({
      kind: detailWord(figure.kind, KINDS, "read") ?? "read",
      query: detailText(figure.query),
      held: detailNumber(figure.held),
      found: detailNumber(figure.found),
      shipped: detailNumber(figure.shipped),
      kept: detailNumber(figure.kept),
      pages: detailRows<SkillFigurePage>(figure.pages, pageOfDetails),
      edges: detailRows<SkillFigureEdge>(figure.edges, edgeOfDetails),
      names: detailStrings(figure.names),
      links: detailNumber(figure.links),
      dangling: detailNumber(figure.dangling),
      version: detailNumber(figure.version),
      error: detailText(figure.error),
    }),
    ["pages", "edges", "names"],
  );
}

const badgeOf = (page: SkillFigurePage): string =>
  page.origin === "build" ? "shipped" : "written";

const versionOf = (page: SkillFigurePage): number =>
  page.origin === "written" ? page.version : 0;

const wholePage = (figure: SkillsFigure): boolean =>
  figure.kind === "read" || figure.kind === "write" || figure.kind === "forget";

// A version is said once per call. The header chip carries it for the single
// page a read, a write or a drop moved, so those rows leave it out; a list or a
// search draws several pages and its chip carries shelf counts instead, and a
// call the store refused gets no chip at all, so those rows print it.
function rowVersionOf(figure: SkillsFigure, page: SkillFigurePage): number {
  if (wholePage(figure) && figure.status === "ok") return 0;
  return versionOf(page);
}

const trailingOf = (version: number): string =>
  version > 0 ? `v${String(version)}` : "";

function noteOf(figure: SkillsFigure, page: SkillFigurePage): string {
  if (figure.kind === "search") return page.snippet;
  return wholePage(figure) ? page.reason : "";
}

function pageRowOf(figure: SkillsFigure, page: SkillFigurePage): ToolPaintRow {
  const note = noteOf(figure, page);

  return {
    key: page.name,
    primary: page.name,
    secondary: page.description,
    badge: badgeOf(page),
    members: note === "" ? [] : [note],
    trailing: trailingOf(rowVersionOf(figure, page)),
  };
}

function edgeRowOf(edge: SkillFigureEdge): ToolPaintRow {
  return {
    key: `${edge.from}\u0000${edge.to}`,
    primary: `${edge.from} → ${edge.to}`,
    secondary: edge.kind === "mention" ? "named in the text" : "read with",
    badge: edge.dangling ? "dangling" : "",
    tone: edge.dangling ? "warn" : "neutral",
    members: [],
    trailing: "",
  };
}

function namedRowOf(figure: SkillsFigure, name: string): ToolPaintRow {
  const version =
    figure.status === "ok" || figure.names.length !== 1 ? 0 : figure.version;

  return {
    key: name,
    primary: name,
    secondary: "",
    badge: "",
    members: [],
    trailing: trailingOf(version),
  };
}

export function skillsRowsOf(figure: SkillsFigure | null): ToolPaintRow[] {
  if (figure === null) return [];

  if (figure.kind === "graph")
    return figure.edges.slice(0, ANSWER_ROWS).map(edgeRowOf);

  const pages = figure.pages
    .slice(0, ANSWER_ROWS)
    .map((page) => pageRowOf(figure, page));
  if (pages.length > 0) return pages;

  if (figure.kind === "list" || figure.kind === "search") return [];

  return figure.names
    .slice(0, ANSWER_ROWS)
    .map((name) => namedRowOf(figure, name));
}

export function skillsChipsOf(figure: SkillsFigure | null): ToolRowCell[] {
  if (figure === null) return [];

  if (figure.kind === "list")
    return [...chip("kept", figure.kept), ...chip("shipped", figure.shipped)];

  if (figure.kind === "graph")
    return [
      ...chip("ties", figure.links),
      ...chipWhen(figure.dangling > 0, "dangling", figure.dangling),
    ];

  if (!wholePage(figure)) return [];

  const page = figure.pages[0];
  const version =
    figure.status === "ok"
      ? Math.max(figure.version, page === undefined ? 0 : versionOf(page))
      : 0;
  return chipWhen(version > 0, "version", `v${String(version)}`);
}

function countOf(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

function shownOf(
  shown: number,
  total: number,
  one: string,
  many: string,
): string {
  return shown === total
    ? countOf(total, one, many)
    : `${String(shown)} of ${String(total)}`;
}

export function headLineOf(figure: SkillsFigure): string {
  const shown = figure.pages.length;

  if (figure.kind === "list")
    return partsLine(
      figure.query === "" ? "the shelf" : figure.query,
      shownOf(shown, figure.names.length, "page", "pages"),
    );

  if (figure.kind === "search")
    return partsLine(figure.query, shownOf(shown, figure.found, "hit", "hits"));

  if (figure.kind === "graph")
    return partsLine(
      figure.query === "" ? "the shelf" : figure.query,
      figure.links === 0 ? "no ties" : countOf(figure.links, "tie", "ties"),
    );

  const page = figure.pages[0];
  return page === undefined ? figure.query : page.name;
}

const RUNNING_TEXT: Readonly<Record<string, string>> = {
  [SKILLS_LIST_TOOL]: "listing the shelf",
  [SKILLS_SEARCH_TOOL]: "searching the pages",
  [SKILLS_READ_TOOL]: "opening the page",
  [SKILLS_GRAPH_TOOL]: "walking the ties",
  [SKILLS_WRITE_TOOL]: "writing the page",
  [SKILLS_FORGET_TOOL]: "dropping the page",
};

const EMPTY_TEXT: Readonly<Record<string, string>> = {
  [SKILLS_LIST_TOOL]: "nothing on the shelf matches",
  [SKILLS_SEARCH_TOOL]: "no page holds those words",
  [SKILLS_READ_TOOL]: "no such page",
  [SKILLS_GRAPH_TOOL]: "no page is tied to another",
  [SKILLS_FORGET_TOOL]: "nothing on the shelf to drop",
};

const PREVIEW_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "reading the shelf",
  clean: ["no-results"],
  empty: EMPTY_TEXT,
  emptyDefault: "nothing to show",
  stated: { "not-found": "no such page" },
};

function scopeOf(tool: string, figure: SkillsFigure): string {
  if (figure.status !== "ok")
    return headerLineOf(figure.query === "" ? tool : figure.query, [
      errorLineOf(figure.error),
    ]);
  return headLineOf(figure);
}

export function skillsPreviewOf(item: ToolTranscriptItem): string {
  return toolPreviewLine(
    item,
    skillsFigureOf(item.details),
    PREVIEW_WORDS,
    scopeOf,
  );
}

export function skillsChipsFor(item: ToolTranscriptItem): ToolRowCell[] {
  return skillsChipsOf(skillsFigureOf(item.details));
}
