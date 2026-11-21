import type { IconName } from "adwaita-gpuix";
import {
  revisionBandOf,
  revisionWindowOf,
  type RevisionBandRow,
} from "../../core/lib/composer/revisions";
import { PANEL_REVISION_ROWS, REVISION_LINE_CHARS } from "../constants";
import type { SkillRevision, SkillRow } from "../types";

export interface PickedRevision {
  name: string;
  version: number;
}

export interface PageRevisionRow extends RevisionBandRow {
  description: string;

  body: string;
}

const ACTION_WORDS: Record<SkillRevision["action"], string> = {
  write: "kept",
  replace: "replaced",
  forget: "dropped",
};

const ACTION_ICONS: Record<SkillRevision["action"], IconName> = {
  write: "add",
  replace: "edit-note",
  forget: "delete",
};

export const revisionWordOf = (action: SkillRevision["action"]): string =>
  ACTION_WORDS[action];

export const revisionIconOf = (action: SkillRevision["action"]): IconName =>
  ACTION_ICONS[action];

export function revisionRowsOf(
  revisions: readonly SkillRevision[],
): PageRevisionRow[] {
  return revisions.map((revision) => ({
    ...revisionBandOf(
      {
        version: revision.version,
        word: revisionWordOf(revision.action),
        icon: revisionIconOf(revision.action),
        reason: revision.writeReason,
        at: revision.createdAt,
      },
      { lineChars: REVISION_LINE_CHARS },
    ),
    description: revision.description,
    body: revision.body,
  }));
}

export interface PagePaneFacts {
  page: SkillRow | undefined;

  revisions: readonly SkillRevision[];

  picked: PickedRevision | null;

  focused: boolean;

  emptyText: string;
}

export interface PagePaneResult {
  name: string;

  rows: PageRevisionRow[];

  at: number;

  total: number;

  chosen: number;

  live: number;

  focused: boolean;

  standing: boolean;

  unreadable: boolean;

  line: string;

  body: string;

  emptyText: string;
}

export function pageFactsOf(facts: PagePaneFacts): PagePaneResult {
  const { page, revisions, picked, focused, emptyText } = facts;
  const name = page?.name ?? picked?.name ?? "";

  if (page === undefined && revisions.length === 0)
    return {
      name,
      rows: [],
      at: -1,
      total: 0,
      chosen: 0,
      live: 0,
      focused,
      standing: false,
      unreadable: false,
      line: "",
      body: "",
      emptyText,
    };

  const mine = picked !== null && picked.name === name ? picked : null;
  const live = page?.version ?? revisions[0]?.version ?? 0;
  const { listed, at, chosen, entry } = revisionWindowOf(
    revisions,
    mine,
    live,
    PANEL_REVISION_ROWS,
  );

  const standing = page !== undefined && chosen === page.version;

  const line = standing
    ? (page?.description ?? entry?.description ?? "")
    : (entry?.description ?? page?.description ?? "");
  const body = standing ? (page?.body ?? "") : (entry?.body ?? "");

  return {
    name,
    rows: revisionRowsOf(listed),
    at,
    total: Math.max(revisions.length, live),
    chosen,
    live,
    focused,
    standing,
    unreadable: entry !== undefined && body === "",
    line,
    body,
    emptyText: "",
  };
}
