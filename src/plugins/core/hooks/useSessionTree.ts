import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useGpuixRequired, type PublicInstance } from "@gpuix/react";
import { useListFollow } from "adwaita-gpuix";
import type { EventPayload } from "@gpuix/native";
import type { SessionTreeNode } from "@earendil-works/pi-coding-agent";
import type { TreeSnapshot } from "../lib/session/chatSession";
import {
  ascendRow,
  buildTreeModel,
  DEFAULT_TREE_FILTER,
  descendRow,
  EMPTY_MODEL,
  indexRows,
  TREE_FILTER_LABEL,
  TREE_FILTERS,
  treeCursorOf,
  type TreeFilter,
  type TreeModel,
  type TreeRow,
} from "../lib/session/sessionTree";
import {
  TREE_FILTER_ACTION,
  TREE_SHORTCUTS,
  matchShortcut,
} from "../lib/session/shortcuts";
import { keyOf, modsOf } from "../lib/ui/keyEvents";
import { clamp } from "../../../utils/clamp";
import { ROW_HEIGHT } from "../lib/ui/tokens";

const PAGE_ROWS = 8;

interface TreeData {
  tree: SessionTreeNode[] | null;
  leafId: string | null;
}

export interface SessionTreeOptions {
  data: TreeSnapshot | null;

  enabled: boolean;

  query: string;

  onNavigate: (row: TreeRow) => void;
}

export interface SessionTreeApi extends TreeModel {
  filter: TreeFilter;

  filterLabel: string;
  tree: SessionTreeNode[];
  leafId: string | null;
  sel: number;
  selected: TreeRow | null;
  listRef: { current: PublicInstance | null };
  select(index: number): void;
  setFilter(filter: TreeFilter): void;
  cycleFilter(): void;

  onKey(event: EventPayload): boolean;
}

export function useSessionTree(options: SessionTreeOptions): SessionTreeApi {
  const { data, enabled, query, onNavigate } = options;
  const renderer = useGpuixRequired();
  const listRef = useRef<PublicInstance | null>(null);
  const ensureVisible = useListFollow(listRef, renderer, ROW_HEIGHT);

  const [filter, setFilterState] = useState<TreeFilter>(DEFAULT_TREE_FILTER);

  // The point the cursor stands on, named rather than numbered: the rows are
  // rebuilt whenever the session, the filter or the query changes, and a number
  // means another row in the rows that came after it.
  const [stoodOn, setStoodOn] = useState<string | null>(null);

  const snapshot = useMemo<TreeData>(() => {
    if (!enabled || data === null) return { tree: null, leafId: null };
    return { tree: data.tree, leafId: data.leafId };
  }, [enabled, data]);

  const model = useMemo(
    () =>
      snapshot.tree === null
        ? { ...EMPTY_MODEL }
        : buildTreeModel(snapshot.tree, snapshot.leafId, filter, query),
    [snapshot, filter, query],
  );

  const rows = model.rows;

  // The cursor is read off these rows in the same render that draws them. It
  // used to be placed by an effect once the rows were there, which committed
  // one picture with the cursor on the first row and a second with it on the
  // point the session stands on: opening the panel showed the cursor walk down.
  const sel = treeCursorOf(rows, model.leafIndex, stoodOn);

  // And the standing is written back in that same render, so that the next
  // rebuild of the rows — a fresh answer, a filter, a query — is handed the
  // point the cursor stands on rather than the point the session has since
  // moved to. React runs the component again with what it was told during a
  // render and draws nothing of the render that said so, so no picture is ever
  // drawn before the cursor has its place; remembering it in an effect would
  // draw one, and the person would watch the cursor walk to the next row.
  const standing = rows[sel];
  if (standing !== undefined && standing.id !== stoodOn)
    setStoodOn(standing.id);

  // Closing the panel forgets the point the cursor stood on, so opening it
  // again opens it on the point the session stands on. The forgetting happens
  // while no picture of the panel is being drawn.
  useEffect(() => {
    if (!enabled) setStoodOn(null);
  }, [enabled]);

  // A list only says where it stands once it has been laid out, which is after
  // the render that mounted it, so the renders before that one try again until
  // the list can say its own height. Once it can, the try belongs to the cursor
  // and not to the render: a scroll the list is carried by reports a range, the
  // panel redraws the window of rows from that range, and the cursor then reads
  // as off screen again, so the next render scrolls once more. Tried per render
  // the scroll and the redraw chase each other for as long as the panel stands,
  // and React stops the page with "maximum update depth exceeded".
  const carried = useRef<string | null>(null);
  useEffect(() => {
    if (rows.length === 0) return;
    const id = listRef.current?.id;
    const anchor = id === undefined ? null : renderer.getListScrollTop?.(id);
    // No list, or a list nobody has measured yet: there is no view to carry the
    // cursor into, and a later render will be told the height.
    if (anchor === null || anchor === undefined || !(anchor[2] ?? 0)) return;
    // The list's id stands in the figure so that a panel closed and opened
    // again, with the cursor on the same point, carries it in once more.
    const stand = `${String(id)}:${String(rows.length)}:${String(sel)}`;
    if (carried.current === stand) return;
    carried.current = stand;
    ensureVisible(sel);
  });

  const select = useCallback(
    (index: number): void => {
      const row = rows[index];
      if (row !== undefined) setStoodOn(row.id);
    },
    [rows],
  );

  const move = useCallback(
    (delta: number): boolean => {
      if (rows.length === 0) return false;
      select((sel + delta + rows.length) % rows.length);
      return true;
    },
    [rows.length, sel, select],
  );

  const page = useCallback(
    (delta: number): boolean => {
      if (rows.length === 0) return false;
      select(clamp(sel + delta * PAGE_ROWS, rows.length - 1));
      return true;
    },
    [rows.length, sel, select],
  );

  const jump = useCallback(
    (index: number | undefined): boolean => {
      if (index === undefined) return false;
      select(index);
      return true;
    },
    [select],
  );

  const setFilter = useCallback((next: TreeFilter): void => {
    setFilterState(next);
  }, []);

  const cycleFilter = useCallback((): void => {
    setFilterState(
      (prev) =>
        TREE_FILTERS[(TREE_FILTERS.indexOf(prev) + 1) % TREE_FILTERS.length],
    );
  }, []);

  const index = useMemo(() => indexRows(rows), [rows]);

  const descend = useCallback(
    (): boolean => jump(descendRow(rows, index, sel)),
    [index, jump, rows, sel],
  );

  const ascend = useCallback(
    (): boolean => jump(ascendRow(rows, index, sel)),
    [index, jump, rows, sel],
  );

  const jumpHere = useCallback((): boolean => {
    const row = rows[sel];
    if (row === undefined) return false;
    onNavigate(row);
    return true;
  }, [onNavigate, rows, sel]);

  const pickFilter = useCallback(
    (id: string): boolean => {
      const next = TREE_FILTER_ACTION[id] as TreeFilter | undefined;
      if (next === undefined) return false;
      setFilterState(next === filter ? DEFAULT_TREE_FILTER : next);
      return true;
    },
    [filter],
  );

  const keyActions = useMemo<Record<string, () => boolean>>(
    () => ({
      up: () => move(-1),
      down: () => move(1),
      "page-up": () => page(-1),
      "page-down": () => page(1),
      home: () => jump(0),
      end: () => jump(rows.length - 1),
      "branch-up": () => ascend(),
      "branch-down": () => descend(),
      "filter-cycle": () => {
        cycleFilter();
        return true;
      },
      jump: jumpHere,

      close: () => false,
    }),
    [ascend, cycleFilter, descend, jump, jumpHere, move, page, rows.length],
  );

  const onKey = useCallback(
    (event: EventPayload): boolean => {
      if (!enabled || rows.length === 0) return false;
      const match = matchShortcut(TREE_SHORTCUTS, keyOf(event), modsOf(event));
      if (match === null) return false;
      const act = keyActions[match.id];
      return act === undefined ? pickFilter(match.id) : act();
    },
    [enabled, keyActions, pickFilter, rows.length],
  );

  // The panel's whole state as one object: the composer band is built out of it,
  // and a fresh object on every paint of the window says the tree moved when the
  // tree did not.
  return useMemo(
    () => ({
      ...model,
      filter,
      filterLabel: TREE_FILTER_LABEL[filter],
      tree: snapshot.tree ?? [],
      leafId: snapshot.leafId,
      sel,
      selected: rows[sel] ?? null,
      listRef,
      select,
      setFilter,
      cycleFilter,
      onKey,
    }),
    [
      model,
      filter,
      snapshot.tree,
      snapshot.leafId,
      sel,
      rows,
      select,
      setFilter,
      cycleFilter,
      onKey,
    ],
  );
}
