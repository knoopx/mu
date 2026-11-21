import { TRAIL_ROWS } from "../constants";
import { kindLabel, slugOf } from "./kinds";
import { linkTargetsOf } from "./graph";
import { counted, countedAs, partsLine } from "../../core/lib/agent/toolText";
import type { Concept, MemoryFigure, MemoryVersion, ReadScope } from "../types";

export const handleOf = (concept: Concept): string =>
  slugOf(concept.kind, concept.name);

const hitLineOf = (concept: Concept): string =>
  `- ${concept.name} (${kindLabel(concept.kind)}, ${
    concept.scope
  }) — ${concept.summary}`;

const versionLineOf = (version: MemoryVersion): string =>
  `  v${String(version.version)} ${version.action}: ${version.reason}${
    version.summary === "" ? "" : ` — said: ${version.summary}`
  }`;

export function recordTextOf(
  concept: Concept,
  versions: readonly MemoryVersion[] = [],
): string {
  const lines = [
    `${concept.name} v${String(concept.version)} [${concept.scope}/${
      concept.kind
    }]`,
    `  ${concept.summary}`,
    `  importance=${String(concept.importance)}${
      concept.tags.length === 0 ? "" : ` tags=${concept.tags.join(",")}`
    }`,
  ];

  if (concept.attributes.length > 0)
    lines.push(
      `  ${concept.attributes
        .map((entry) => `${entry.label}=${entry.value}`)
        .join(" ")}`,
    );

  const targets = linkTargetsOf(concept);
  if (targets.length > 0) lines.push(`  links: ${targets.join(", ")}`);

  lines.push("", concept.details === "" ? "(no details)" : concept.details, "");
  lines.push(
    `Reason: ${concept.writeReason === "" ? "none stated" : concept.writeReason}`,
  );
  lines.push(`Read ${counted(concept.accessCount, "time")}`);

  const trail = versions.slice(0, TRAIL_ROWS).map(versionLineOf);
  if (trail.length > 0)
    lines.push(
      "",
      `History (${String(versions.length)} ${
        versions.length === 1 ? "version" : "versions"
      }, newest first):`,
      ...trail,
    );

  return lines.join("\n");
}

const scopeHeldOf = (scope: ReadScope): string =>
  scope === "project"
    ? "for this folder"
    : scope === "global"
      ? "in the user's own records"
      : "in this project's or the user's records";

export function searchAnswerOf(figure: MemoryFigure): string {
  if (figure.concepts.length === 0)
    return figure.query === ""
      ? "The store holds nothing for this project or this user yet."
      : `Nothing matches ${JSON.stringify(figure.query)} — try fewer words, or a word you half remember (a tag, a person's name, a system).`;

  const head = `Matches for ${JSON.stringify(figure.query)}:`;
  const readNext =
    "Read one whole with `memory-get` by its id or name before acting on it.";
  return [head, ...figure.concepts.map(hitLineOf), readNext].join("\n");
}

export function catalogAnswerOf(figure: MemoryFigure): string {
  if (figure.concepts.length === 0)
    return `Nothing is stored ${scopeHeldOf(figure.scope)} yet.`;

  const head = `What is stored ${scopeHeldOf(figure.scope)}, in reading order:`;
  const next =
    figure.total > figure.concepts.length
      ? "Narrow it with `memory-search`, or open the memories panel (`ctrl+shift+u`)."
      : "Read one whole with `memory-get`.";
  return [head, ...figure.concepts.map(hitLineOf), next]
    .filter((line) => line !== "")
    .join("\n");
}

export function getAnswerOf(
  concept: Concept,
  versions: readonly MemoryVersion[],
): string {
  return [
    recordTextOf(concept, versions),
    "",
    `Update it with \`memory-update\` naming version ${String(concept.version)}.`,
  ].join("\n");
}

export function historyAnswerOf(
  concept: Concept | null,
  asked: string,
  versions: readonly MemoryVersion[],
): string {
  const head =
    concept === null
      ? `${asked}, newest first. The record has been forgotten; these are what it said, and
why it stopped.`
      : `${handleOf(concept)}, newest first. The record now stands at v${String(
          concept.version,
        )}.`;
  return [head, ...versions.map(versionLineOf)].join("\n");
}

export function writeAnswerOf(figure: MemoryFigure): string {
  const concept = figure.concepts[0];
  if (concept === undefined) return figure.error;

  switch (figure.kind) {
    case "add":
      return [
        `Remembered ${concept.scope} ${kindLabel(concept.kind)} "${
          concept.name
        }" (${handleOf(concept)}) as v${String(concept.version)}.`,
      ].join("\n");
    case "update":
      return `Updated ${handleOf(concept)} to v${String(concept.version)}${
        figure.reason === "" ? "" : `: ${figure.reason}`
      }. The next write names v${String(concept.version)}.`;
    case "forget":
      return `Forgot ${handleOf(concept)} at v${String(
        concept.version,
      )}${figure.reason === "" ? "" : `: ${figure.reason}`}. Its row and its history stay queryable; ${counted(
        figure.held,
        "concept",
      )} ${figure.held === 1 ? "stands" : "stand"} in the store.`;
    default:
      return recordTextOf(concept, figure.versions);
  }
}

export function headLineOf(figure: MemoryFigure): string {
  const concept = figure.concepts[0];
  switch (figure.kind) {
    case "search":
      return partsLine(
        figure.query === "" ? "the store" : figure.query,
        `${String(figure.concepts.length)} of ${String(figure.total)}`,
      );
    case "catalog":
      return partsLine(
        `${figure.scope} scope`,
        `${String(figure.concepts.length)} of ${String(figure.total)}`,
      );
    case "history":
      return concept === undefined
        ? figure.query
        : partsLine(
            handleOf(concept),
            `${String(figure.versions.length)} versions`,
          );
    case "get":
      return concept === undefined
        ? figure.query
        : partsLine(handleOf(concept), `v${String(concept.version)}`);
    default:
      return concept === undefined
        ? figure.query
        : partsLine(handleOf(concept), `v${String(concept.version)}`);
  }
}
