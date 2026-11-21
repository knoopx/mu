import { useCallback, useEffect, useState } from "react";
import type { EventPayload } from "@gpuix/native";
import type { NativeRenderer } from "@gpuix/native/host";
import type { PublicInstance } from "@gpuix/react";

const FALLBACK_VIEWPORT_ROWS = 16;

const EDGE_ROWS = 2;

export interface ListWindowSpec {
  count: number;

  rowHeight: number;

  viewportRows: number;

  rangeStart: number;

  rangeEnd: number;

  pin: number;

  overdrawPx: number;
}

export interface ListWindowRange {
  windowStart: number;
  windowCount: number;
}

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(value, high));

export function listWindowOf(spec: ListWindowSpec): ListWindowRange {
  const {
    count,
    rowHeight,
    viewportRows,
    rangeStart,
    rangeEnd,
    pin,
    overdrawPx,
  } = spec;
  if (count <= 0) return { windowStart: 0, windowCount: 0 };

  const row = Math.max(1, rowHeight);
  const pad = Math.ceil(overdrawPx / row) + EDGE_ROWS;
  const shown = Math.max(1, Math.round(viewportRows));
  const cursor = clamp(pin, 0, count - 1);
  const reported = clamp(rangeStart, 0, count - 1);

  const first = Math.min(reported, cursor);
  const last = Math.max(
    clamp(rangeEnd, 0, count),
    reported + shown,
    Math.min(cursor + 1, count),
  );

  const windowStart = Math.max(0, first - pad);
  const windowEnd = Math.min(count, last + pad);
  return { windowStart, windowCount: Math.max(0, windowEnd - windowStart) };
}

export function listViewportRows(
  renderer: NativeRenderer,
  listRef: { current: PublicInstance | null },
  rowHeight: number,
): number {
  const id = listRef.current?.id;
  if (id === undefined) return FALLBACK_VIEWPORT_ROWS;
  const height = renderer.getListScrollTop?.(id)?.[2] ?? 0;
  if (height <= 0) return FALLBACK_VIEWPORT_ROWS;
  return Math.max(1, Math.ceil(height / rowHeight));
}

export interface ListWindow extends ListWindowRange {
  itemCount: number;
  overdraw: number;

  onVisibleRange(event: EventPayload): void;

  slice<T>(items: readonly T[]): readonly T[];

  at(offset: number): number;
}

export function useListWindow(
  count: number,
  rowHeight: number,
  pin: number,
  renderer: NativeRenderer,
  listRef: { current: PublicInstance | null },
  overdrawPx = 240,
): ListWindow {
  const [range, setRange] = useState({ start: 0, end: 0 });
  const [viewportRows, setViewportRows] = useState(FALLBACK_VIEWPORT_ROWS);

  // How many rows fit the viewport is a layout read, so it is taken where the
  // layout is known to have moved: once the list has been stood up, and again on
  // every range the list reports. Taken after every paint instead, it wrote state
  // at the end of every paint — and since that figure decides which rows the list
  // holds, the next paint moved the layout, which asked for another read, which
  // painted again, until React cut the cycle off.
  const measure = useCallback((): void => {
    const rows = listViewportRows(renderer, listRef, rowHeight);
    setViewportRows((prev) => (prev === rows ? prev : rows));
  }, [renderer, listRef, rowHeight]);

  useEffect(measure, [measure]);

  const onVisibleRange = useCallback(
    (event: EventPayload): void => {
      const start = Math.max(0, event.startIndex ?? 0);
      const end = Math.max(start, event.endIndex ?? 0);
      setRange((prev) =>
        prev.start === start && prev.end === end ? prev : { start, end },
      );
      measure();
    },
    [measure],
  );

  const rangeOf = listWindowOf({
    count,
    rowHeight,
    viewportRows,
    rangeStart: range.start,
    rangeEnd: range.end,
    pin,
    overdrawPx,
  });

  const { windowStart, windowCount } = rangeOf;
  return {
    itemCount: count,
    windowStart,
    windowCount,
    overdraw: overdrawPx,
    onVisibleRange,
    slice: <T>(items: readonly T[]): readonly T[] =>
      items.slice(windowStart, windowStart + windowCount),
    at: (offset: number): number => windowStart + offset,
  };
}
