import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Shortcut } from "adwaita-gpuix/shortcuts";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import type { BandCursor } from "../../core/lib/composer/panelCursor";
import type { PanelContext } from "../../core/lib/plugin/manifest";
import {
  listedRevisions,
  revisionBandCursor,
} from "../../core/lib/composer/revisions";
import { PANEL_REVISION_ROWS, PANEL_ROWS_CAP } from "../constants";
import { memoryPanelRows } from "../lib/panelRows";
import { builtinOf, isBuiltinPage, refusalOf } from "../lib/builtin";
import { paneFactsOf, type PickedRevision, type RecordView } from "../lib/pane";
import { halfHints } from "../lib/shortcuts";
import { linkCountsOf } from "../lib/graph";
import {
  forgetNoticeOf,
  memoriesEmptyText,
  memoriesStatusText,
} from "../lib/panelStatus";
import { memoryStore, type ConceptPage } from "../lib/store";
import type { MemoryRecordPaneProps } from "../components/MemoryRecordPane";
import type { BandFocus, Concept, MemoryRevision, MemoryState } from "../types";

const NO_PAGE: ConceptPage = { concepts: [], total: 0, refused: 0 };
const NO_STATE: MemoryState = {
  concepts: [],
  loadedAt: 0,
  error: "",
  refused: 0,
  db: "",
  projectId: "",
  loaded: false,
};
const NO_REVISIONS: MemoryRevision[] = [];

// A built-in page has no versions, so its band has one half: Tab finds
// nothing to walk and the record keeps its plate.
const ONE_HALF_CURSOR: BandCursor = {
  rows: 0,
  held: false,
  focus: () => {},
  step: () => {},
};

export interface MemoryPanelApi {
  rows: ComposerPanelRow[];
  total: number;
  statusText: string;
  emptyText: string;
  error: string;

  keys: readonly Shortcut[];

  band: number | undefined;

  panePropsOf(key: string): MemoryRecordPaneProps;

  cursorOf(key: string): BandCursor;

  drop(name: string): string;
}

export function useMemoryPanel(ctx: PanelContext): MemoryPanelApi {
  const { query, open, windowWidth } = ctx;
  const [generation, repaint] = useState(0);

  const [view, setView] = useState<RecordView>("words");
  const [picked, setPicked] = useState<PickedRevision | null>(null);
  const [focus, setFocus] = useState<BandFocus>("records");

  useEffect(() => {
    if (!open) return;
    setFocus("records");
    memoryStore.reload();
    repaint((n) => n + 1);
  }, [open]);

  const state = useMemo(
    (): MemoryState => (open ? memoryStore.ensureLoaded() : NO_STATE),
    [open, generation],
  );

  const links = useMemo(() => linkCountsOf(state.concepts), [state]);

  const page = useMemo((): ConceptPage => {
    if (!open) return NO_PAGE;
    const word = query.trim();
    return word === ""
      ? memoryStore.list("all", PANEL_ROWS_CAP)
      : memoryStore.search(word, "all", PANEL_ROWS_CAP);
  }, [open, query, generation]);

  const rows = useMemo(
    () => memoryPanelRows(page.concepts, links),
    [page, links],
  );

  const found = useCallback(
    (name: string): Concept | undefined =>
      state.concepts.find((concept) => concept.name === name),
    [state],
  );

  const past = useRef(new Map<string, MemoryRevision[]>());

  useEffect(() => {
    past.current.clear();
  }, [generation, open]);

  const revisionsOf = useCallback(
    (concept: Concept): MemoryRevision[] => {
      if (!open) return NO_REVISIONS;
      const kept = past.current.get(concept.name);
      if (kept !== undefined) return kept;
      const read = memoryStore.revisions(concept.name);
      past.current.set(concept.name, read);
      return read;
    },
    [open],
  );

  const panePropsOf = useCallback(
    (key: string): MemoryRecordPaneProps => {
      const concept = found(key);

      const facts = paneFactsOf({
        concept,
        revisions: concept === undefined ? NO_REVISIONS : revisionsOf(concept),
        picked,
        view,
        focused: focus === "versions",
        emptyText:
          rows.length === 0
            ? "no record matches the words you typed"
            : "move the cursor onto a record to read it",
      });

      return {
        ...facts,

        onSelect: (version: number) => {
          if (concept !== undefined) setPicked({ name: concept.name, version });
        },
        onView: setView,
      };
    },
    [focus, found, picked, revisionsOf, rows.length, view],
  );

  const cursorOf = useCallback(
    (key: string): BandCursor => {
      const concept = found(key);

      if (concept !== undefined && isBuiltinPage(concept))
        return ONE_HALF_CURSOR;

      const listed =
        concept === undefined
          ? NO_REVISIONS
          : listedRevisions(revisionsOf(concept), PANEL_REVISION_ROWS);
      const mine =
        concept !== undefined && picked !== null && picked.name === concept.name
          ? picked
          : null;

      return revisionBandCursor({
        listed,
        held: focus === "versions",
        picked: mine,
        focus: (target) => setFocus(target === "pane" ? "versions" : "records"),
        pick: (version) => {
          if (concept !== undefined) setPicked({ name: concept.name, version });
        },
      });
    },
    [focus, found, picked, revisionsOf],
  );

  const drop = useCallback(
    (name: string): string => {
      const concept = found(name);
      if (concept === undefined) return "that record is no longer in the store";
      // A built-in page is not in the file, so there is nothing here to drop:
      // the answer says whose code keeps it instead of asking the store.
      if (isBuiltinPage(concept))
        return refusalOf(concept.name, builtinOf(concept));
      const outcome = memoryStore.forget(
        concept.name,
        concept.version,
        "dropped from the memories panel",
      );
      repaint((n) => n + 1);
      return forgetNoticeOf(outcome, concept.name);
    },
    [found],
  );

  const keys = useMemo(() => halfHints(focus), [focus]);

  // One object for one panel state, as usePanelStates holds its map by: it
  // keeps the map it had only while every panel hands over the object it
  // handed over last time. A fresh one here says this panel moved when it did
  // not, and the band under the log is rebuilt on every paint of the log.
  return useMemo(
    () => ({
      rows,
      band: windowWidth,
      total: page.total,
      statusText: memoriesStatusText(state, page, rows.length, query),
      keys,
      emptyText: memoriesEmptyText(query),
      error: state.error,
      panePropsOf,
      cursorOf,
      drop,
    }),
    [rows, windowWidth, page, state, query, keys, panePropsOf, cursorOf, drop],
  );
}
