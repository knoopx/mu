import { cappedPanelStatusText } from "../../core/lib/composer/options";
import { PANEL_ROWS_CAP } from "../constants";
import { isBuiltinPage } from "./builtin";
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

// Who the store holds each of these from: what this folder kept, what the user
// kept, and what this build has built-in beside them. A built-in page is nobody's
// record, so it is counted in its own words.
function scopeSplitOf(concepts: readonly Concept[]): string[] {
  const builtin = concepts.filter((concept) => isBuiltinPage(concept)).length;
  const kept = concepts.filter((concept) => !isBuiltinPage(concept));
  const global = kept.filter((concept) => concept.scope === "global").length;
  const project = kept.length - global;
  return [
    ...(project === 0 ? [] : [`${String(project)} this project's`]),
    ...(global === 0 ? [] : [`${String(global)} the user's`]),
    ...(builtin === 0 ? [] : [`${String(builtin)} built-in`]),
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
