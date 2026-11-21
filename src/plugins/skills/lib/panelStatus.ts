import { cappedPanelStatusText } from "../../core/lib/composer/options";
import { PANEL_ROWS_CAP } from "../constants";
import type { ForgetResult } from "./store";
import type { SkillShelf } from "../types";

export function skillsStatusText(
  shelf: SkillShelf,
  visible: number,
  query: string,
): string {
  const base = cappedPanelStatusText(
    "skills",
    shelf.rows.length,
    visible,
    query,
    PANEL_ROWS_CAP,
    "in this session",
  );
  if (shelf.rows.length === 0) return base;
  const parts = [
    ...(shelf.built === 0 ? [] : [`${String(shelf.built)} shipped by plugins`]),
    ...(shelf.written === 0
      ? []
      : [`${String(shelf.written)} kept by sessions`]),
  ];
  return parts.length === 0 ? base : `${base} — ${parts.join(", ")}`;
}

export function skillsEmptyText(query: string): string {
  return query.trim() === ""
    ? "this session carries no skill — a plugin ships one in its own code, and `skills-write` keeps one this session worked out"
    : `no skill holds "${query.trim()}" — the search reaches inside the bodies, so a word inside a skill would have listed it`;
}

export function dropNoticeOf(outcome: ForgetResult, name: string): string {
  switch (outcome.status) {
    case "forgotten":
      return `"${name}" is gone`;
    case "conflict":
      return `"${name}" did not go: ${outcome.why}`;
    case "not-found":
      return outcome.names.length === 0
        ? `"${name}" is already gone, and this session carries no other skill`
        : `"${name}" is already gone — it holds ${outcome.names.join(", ")}`;
    case "rejected":
      return `"${name}" did not go: ${outcome.error}`;
  }
}
