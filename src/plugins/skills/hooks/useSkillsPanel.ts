import type { Shortcut } from "adwaita-gpuix/shortcuts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import type { PanelContext } from "../../core/lib/plugin/manifest";
import { PANEL_REVISION_ROWS, PANEL_ROWS_CAP } from "../constants";
import type { BandCursor } from "../../core/lib/composer/panelCursor";
import {
  listedRevisions,
  revisionBandCursor,
} from "../../core/lib/composer/revisions";
import type { SkillPagePaneProps } from "../components/SkillPagePane";
import {
  danglingOf,
  linkCountsOf,
  linksOf,
  neighbourhoodOf,
} from "../lib/links";
import { graphLinesOf, skillPanelRows } from "../lib/panelRows";
import { pageFactsOf, type PickedRevision } from "../lib/revisions";
import { halfHints, type SkillsHalf } from "../lib/shortcuts";
import {
  dropNoticeOf,
  skillsEmptyText,
  skillsStatusText,
} from "../lib/panelStatus";
import type { SkillStore } from "../lib/store";
import type { SkillRevision, SkillRow, SkillShelf } from "../types";

const NO_SHELF: SkillShelf = { rows: [], built: 0, written: 0, error: "" };

export interface SkillsPanelApi {
  rows: ComposerPanelRow[];

  total: number;

  statusText: string;
  emptyText: string;
  error: string;

  band: number | undefined;

  half: SkillsHalf;

  keysOf(name: string): readonly Shortcut[];

  cursorOf(name: string): BandCursor;

  panePropsOf(name: string): SkillPagePaneProps;

  take(name: string): void;

  drop(name: string): string;
}

export function useSkillsPanel(
  store: SkillStore,
  ctx: PanelContext,
): SkillsPanelApi {
  const { query, open, actions, windowWidth } = ctx;
  const [generation, repaint] = useState(0);

  const [half, setHalf] = useState<SkillsHalf>("pages");
  const [picked, setPicked] = useState<PickedRevision | null>(null);

  useEffect(() => {
    if (open) return;
    setHalf("pages");
    setPicked(null);
  }, [open]);

  const shelf = useMemo(
    (): SkillShelf => (open ? store.shelf() : NO_SHELF),
    [store, open, generation],
  );

  const pages = useMemo((): SkillRow[] => {
    if (!open) return [];
    const word = query.trim();
    if (word === "") return shelf.rows.slice(0, PANEL_ROWS_CAP);
    return store.search(word, PANEL_ROWS_CAP).hits.map((hit) => hit.row);
  }, [store, open, query, shelf]);

  const ties = useMemo(() => linkCountsOf(shelf.rows), [shelf]);

  const rows = skillPanelRows(pages, ties);

  const past = useRef(new Map<string, SkillRevision[]>());
  const readFor = useRef(0);

  const revisionsOf = useCallback(
    (name: string): SkillRevision[] => {
      if (readFor.current !== generation) {
        readFor.current = generation;
        past.current.clear();
      }
      const kept = past.current.get(name);
      if (kept !== undefined) return kept;
      const read = store.revisionsOf(name).revisions;
      past.current.set(name, read);
      return read;
    },
    [store, generation],
  );

  const panePropsOf = useCallback(
    (name: string): SkillPagePaneProps => {
      const page = store.find(name);
      const links = linksOf(shelf.rows);

      const facts = pageFactsOf({
        page: page ?? undefined,
        revisions: page === null ? [] : revisionsOf(name),
        picked,
        focused: half === "revisions",
        emptyText:
          pages.length === 0
            ? "no page matches the words you typed"
            : "a page this build ships has no writes of its own",
      });
      return {
        ...facts,

        graph:
          page === null
            ? []
            : graphLinesOf(
                page,
                neighbourhoodOf(page, shelf.rows),
                danglingOf(links.filter((link) => link.from === page.name)),
              ),

        onSelect: (version: number) => setPicked({ name, version }),
      };
    },
    [half, linksOf, pages.length, picked, revisionsOf, shelf],
  );

  const keysOf = useCallback(
    (name: string): readonly Shortcut[] =>
      listedRevisions(revisionsOf(name), PANEL_REVISION_ROWS).length === 0
        ? []
        : halfHints(half),
    [half, revisionsOf],
  );

  const cursorOf = useCallback(
    (name: string): BandCursor => {
      const listed = listedRevisions(revisionsOf(name), PANEL_REVISION_ROWS);
      const mine = picked !== null && picked.name === name ? picked : null;

      return revisionBandCursor({
        listed,

        held: half === "revisions" && listed.length > 0,

        picked: mine,

        focus: (target) => setHalf(target === "pane" ? "revisions" : "pages"),

        pick: (version) => setPicked({ name, version }),
      });
    },
    [half, picked, revisionsOf],
  );

  const take = useCallback(
    (name: string): void => {
      actions.pickText(name);
    },
    [actions],
  );

  const drop = useCallback(
    (name: string): string => {
      const page = store.find(name);

      const outcome =
        page === null
          ? { status: "not-found" as const, name, names: store.names() }
          : store.forget(name, page.version);
      repaint((n) => n + 1);
      return dropNoticeOf(outcome, name);
    },
    [store],
  );

  return {
    rows,
    band: windowWidth,
    half,
    keysOf,
    cursorOf,
    panePropsOf,
    total: shelf.rows.length,
    statusText: skillsStatusText(shelf, rows.length, query),
    emptyText: skillsEmptyText(query),
    error: shelf.error,
    take,
    drop,
  };
}
