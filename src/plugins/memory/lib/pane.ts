import {
  revisionWindowOf,
  type RevisionBandRow,
} from "../../core/lib/composer/revisions";
import {
  BUILTIN_PAGE_VERSION,
  builtinOf,
  isBuiltinPage,
  pageSnapshotOf,
} from "./builtin";
import { recordChangeOf, type RecordChange } from "./diff";
import { revisionRowsOf, type RevisionRow } from "./revisions";
import { PANEL_REVISION_ROWS } from "../constants";
import type { Concept, MemoryRevision, MemorySnapshot } from "../types";

export interface PickedRevision {
  name: string;
  version: number;
}

export type RecordView = "words" | "change";

export interface PaneFacts {
  concept: Concept | undefined;

  revisions: readonly MemoryRevision[];

  picked: PickedRevision | null;

  view: RecordView;

  focused: boolean;

  emptyText: string;
}

export interface PaneFactsResult {
  name: string;
  rows: RevisionRow[];

  at: number;

  total: number;
  chosen: number;
  live: number;
  focused: boolean;
  view: RecordView;
  snapshot: MemorySnapshot | null;
  change: RecordChange;
  priorMissing: boolean;
  emptyText: string;

  /** Which plugin's code holds the built-in page; "" when the record is stored. */
  builtin: string;
}

const NO_CHANGE: RecordChange = {
  patch: "",
  added: 0,
  removed: 0,
  unchanged: true,
  wholesale: false,
};

export function paneFactsOf(facts: PaneFacts): PaneFactsResult {
  const { concept, revisions, picked, view, focused, emptyText } = facts;

  if (concept === undefined)
    return {
      name: "",
      rows: [],
      at: -1,
      total: 0,
      chosen: 0,
      live: 0,
      focused,
      view,
      snapshot: null,
      change: NO_CHANGE,
      priorMissing: false,
      emptyText,
      builtin: "",
    };

  // A built-in page has no versions to list and no earlier version to measure
  // it against: its words ride in the plugin's own code, so the pane reads them
  // off the concept and says whose code keeps them true.
  if (isBuiltinPage(concept))
    return {
      name: concept.name,
      rows: [],
      at: -1,
      total: 0,
      chosen: BUILTIN_PAGE_VERSION,
      live: BUILTIN_PAGE_VERSION,
      focused: false,
      view: "words",
      snapshot: pageSnapshotOf(concept),
      change: NO_CHANGE,
      priorMissing: false,
      emptyText: "",
      builtin: builtinOf(concept),
    };

  const mine = picked !== null && picked.name === concept.name ? picked : null;
  const { listed, at, chosen, entry } = revisionWindowOf(
    revisions,
    mine,
    concept.version,
    PANEL_REVISION_ROWS,
  );
  const prior = revisions.find((row) => row.version === chosen - 1);
  const snapshot: MemorySnapshot | null = entry?.snapshot ?? null;

  return {
    name: concept.name,
    rows: revisionRowsOf(listed),
    at,
    total: Math.max(revisions.length, concept.version),
    chosen,
    focused,
    live: concept.version,
    view,
    snapshot,
    change:
      snapshot === null
        ? NO_CHANGE
        : recordChangeOf(prior?.snapshot ?? null, snapshot),
    priorMissing: prior === undefined && chosen > 1,
    emptyText: "",
    builtin: "",
  };
}
