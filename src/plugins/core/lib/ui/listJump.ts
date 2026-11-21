import { useCallback, useEffect, useRef, useState } from "react";
import { useGpuixRequired, type PublicInstance } from "@gpuix/react";
import type { EventPayload } from "@gpuix/native";
import { canonicalKey } from "adwaita-gpuix";
import { parseKey } from "../../../../keys";
import { getKeybindings } from "../../../../keybindings/manager";
import { addInputListener } from "../../../../window/window";

export type JumpDirection = -1 | 1;

export type JumpMove = JumpDirection | "start" | "end";

export const endAnchorOf = (rowCount: number): number => rowCount;

export function jumpTargetRow(
  targets: readonly number[],
  topRow: number,
  direction: JumpDirection,
): number | null {
  if (targets.length === 0) return null;
  if (direction < 0) {
    for (let i = targets.length - 1; i >= 0; i -= 1)
      if (targets[i] < topRow) return targets[i] as number;
    return targets[0] as number;
  }
  for (let i = 0; i < targets.length; i += 1)
    if (targets[i] > topRow) return targets[i] as number;
  return targets[targets.length - 1] as number;
}

function matchesBinding(event: EventPayload, id: string): boolean {
  const parsed = parseKey(getKeybindings().get(id));
  const mods = event.modifiers;
  return (
    canonicalKey(event.key ?? "") === parsed.key &&
    (mods?.ctrl === true) === parsed.ctrl &&
    (mods?.shift === true) === parsed.shift &&
    (mods?.alt === true) === parsed.alt &&
    (mods?.cmd === true) === parsed.cmd
  );
}

export interface ListJumpBindings {
  prev: string;

  next: string;

  start?: string;

  end?: string;
}

export interface ListJumpOptions {
  listRef: { current: PublicInstance | null };

  targets: readonly number[];

  rowCount: number;

  enabled: boolean;

  bindings: ListJumpBindings;
}

export interface ListJump {
  jump: (move: JumpMove) => boolean;

  reveal: (target: number) => boolean;

  toEnd(): void;

  /**
   * Counts the moves the log has made, whether a scroll made them or the app
   * did, and the page reads the figures again on every one of them. A report of
   * a range the list already reported is not a move.
   */
  moves: number;

  onVisibleRange(event: EventPayload): void;
}

export function useListJump(options: ListJumpOptions): ListJump {
  const { listRef, targets, rowCount, enabled, bindings } = options;
  const renderer = useGpuixRequired();

  const live = useRef({ targets, enabled, rowCount });
  live.current = { targets, enabled, rowCount };

  // The list says what it can see when it moves, and the app asks it to say
  // again after a jump of its own, so the page reads the figures anew.
  const [moves, setMoves] = useState(0);
  const moved = useCallback((): void => {
    setMoves((before) => before + 1);
  }, []);

  // The range the list reported last. A report asks for the figures to be read
  // again only when it says what the last one did not: two reports of one range
  // describe one place, and a bump per report re-renders the page, which lays
  // the list out again, which reports again, and so on until React stops it.
  const reported = useRef<{
    start: number | null;
    end: number | null;
  } | null>(null);

  const moveTo = useCallback(
    (target: number): void => {
      const id = listRef.current?.id;
      if (id === undefined) return;
      renderer.scrollToItem?.(id, target, 0);
      moved();
    },
    [listRef, renderer, moved],
  );

  const topRow = useCallback((): number => {
    const id = listRef.current?.id;
    if (id === undefined) return 0;
    return renderer.getListScrollTop?.(id)?.[0] ?? 0;
  }, [listRef, renderer]);

  const toEnd = useCallback((): void => {
    moveTo(endAnchorOf(live.current.rowCount));
  }, [moveTo]);

  const jump = useCallback(
    (move: JumpMove): boolean => {
      if (live.current.enabled === false) return false;
      const stops = live.current.targets;
      const rows = live.current.rowCount;

      if (move === "end") {
        toEnd();
        return true;
      }
      if (move === "start") {
        if (rows <= 1) return false;
        moveTo(0);
        return true;
      }

      if (stops.length < 2) return false;
      const from = topRow();
      const target = jumpTargetRow(stops, from, move);
      if (target === null) return false;
      moveTo(target);
      return true;
    },
    [topRow, moveTo, toEnd],
  );

  const reveal = useCallback(
    (target: number): boolean => {
      if (target < 0 || live.current.rowCount <= 0) return false;
      moveTo(Math.min(target, endAnchorOf(live.current.rowCount)));
      return true;
    },
    [moveTo],
  );

  const jumpRef = useRef(jump);
  jumpRef.current = jump;

  const onVisibleRange = useCallback(
    (event: EventPayload): void => {
      const start =
        typeof event.startIndex === "number" ? event.startIndex : null;
      const end = typeof event.endIndex === "number" ? event.endIndex : null;
      const last = reported.current;
      if (last !== null && last.start === start && last.end === end) return;
      reported.current = { start, end };
      moved();
    },
    [moved],
  );

  useEffect(
    () =>
      addInputListener((event) => {
        const move = jumpMoveOf(event, bindings);
        if (move === null) return false;
        return jumpRef.current(move);
      }),
    [bindings.prev, bindings.next, bindings.start, bindings.end],
  );

  return { jump, reveal, toEnd, moves, onVisibleRange };
}

function jumpMoveOf(
  event: EventPayload,
  bindings: ListJumpBindings,
): JumpMove | null {
  if (bindings.start !== undefined && matchesBinding(event, bindings.start))
    return "start";
  if (bindings.end !== undefined && matchesBinding(event, bindings.end))
    return "end";
  if (matchesBinding(event, bindings.prev)) return -1;
  if (matchesBinding(event, bindings.next)) return 1;
  return null;
}
