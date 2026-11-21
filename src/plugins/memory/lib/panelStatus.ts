import { cappedPanelStatusText } from "../../core/lib/composer/options";
import { PANEL_ROWS_CAP } from "../constants";
import type { Concept, MemoryState } from "../types";
import type { ConceptPage, WriteOutcome } from "./store";

export function memoriesStatusText(
  state: MemoryState,
  page: ConceptPage,
  visible: number,
  query: string,
): string {
  const base = cappedPanelStatusText(
    "memories",
    page.total,
    visible,
    query,
    PANEL_ROWS_CAP,
    "in the store",
  );
  if (page.concepts.length === 0) return base;
  return [
    base,

    ...(query.trim() === "" ? scopeSplitOf(state.concepts) : []),
    ...(state.refused === 0
      ? []
      : [
          `${String(state.refused)} row${state.refused === 1 ? "" : "s"} this build could not read`,
        ]),
  ].join(" · ");
}

function scopeSplitOf(concepts: readonly Concept[]): string[] {
  const global = concepts.filter(
    (concept) => concept.scope === "global",
  ).length;
  const project = concepts.length - global;
  return [
    ...(project === 0 ? [] : [`${String(project)} this project's`]),
    ...(global === 0 ? [] : [`${String(global)} the user's`]),
  ];
}

export function memoriesEmptyText(query: string): string {
  return query.trim() === ""
    ? "nothing is remembered yet — ask the agent to keep something with `memory-add`, and it appears here"
    : `nothing in this project's or your records holds "${query.trim()}"`;
}

export function forgetNoticeOf(outcome: WriteOutcome, name: string): string {
  switch (outcome.status) {
    case "ok":
      return `"${name}" is forgotten — its history stays, so the record can be followed back`;
    case "not-found":
      return `"${name}" is already gone`;
    case "conflict":
      return `"${name}" did not go: ${outcome.error}`;
    default:
      return `"${name}" did not go: ${outcome.error}`;
  }
}
