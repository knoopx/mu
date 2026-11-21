import { useCallback, useEffect, useMemo, useState } from "react";
import { useGpuixRequired } from "@gpuix/react";
import type { EventPayload } from "@gpuix/native";
import type { PublicInstance } from "@gpuix/react";
import { turnStatsById, type TurnStats } from "../lib/agent/turnStats";
import type { TranscriptItem } from "../lib/agent/transcriptState";
import {
  logShownOf,
  type SessionPreviewData,
} from "../lib/session/sessionList";
import type { ComposerMode } from "../lib/composer/mode";
import { useListJump } from "../lib/ui/listJump";
import { logStandsAtEnd } from "../lib/ui/logEnd";
import {
  pointRowAt,
  transcriptPointRows,
  transcriptRowCount,
} from "../lib/ui/transcriptPoints";

export interface TranscriptViewOptions {
  items: readonly TranscriptItem[];

  preview: SessionPreviewData | null;

  mode: ComposerMode;

  askOpen: boolean;

  listRef: { current: PublicInstance | null };

  /** The page the log scrolls in. */
  pageRef: { current: PublicInstance | null };

  /** The probe standing after the log's last row. */
  tailRef: { current: PublicInstance | null };

  endAsked: number;
}

export interface TranscriptView {
  source: readonly TranscriptItem[];

  stats: Map<string, TurnStats>;

  pointRows: readonly number[];

  revealAt(moment: number): boolean;

  /** Ask the log to stand at its end again. */
  toEnd(): void;

  /** False once the page stands anywhere above the log's last message. */
  followsEnd: boolean;

  onVisibleRange: (event: EventPayload) => void;
}

export function useTranscriptView(
  options: TranscriptViewOptions,
): TranscriptView {
  const { items, preview, mode, askOpen, listRef, pageRef, tailRef, endAsked } =
    options;
  const renderer = useGpuixRequired();

  const source: readonly TranscriptItem[] =
    preview === null ? items : preview.items;

  const stats = useMemo(() => turnStatsById(source), [source]);
  const pointRows = useMemo(() => transcriptPointRows(source), [source]);
  const rowCount = transcriptRowCount(source);

  const jump = useListJump({
    listRef,
    targets: pointRows,
    rowCount,
    enabled: jumpingIsOpen(mode, askOpen, pointRows.length, rowCount),
    bindings: {
      prev: "transcript.prevPoint",
      next: "transcript.nextPoint",
      start: "transcript.start",
      end: "transcript.end",
    },
  });

  useEffect(() => {
    if (endAsked === 0) return;
    jump.toEnd();
  }, [endAsked]);

  const revealAt = useCallback(
    (moment: number): boolean => {
      const row = pointRowAt(source, moment);
      return row === null ? false : jump.reveal(row);
    },
    [jump.reveal, source],
  );

  // The answer is read off where the rows are painted, so it stands for the page
  // as it is: any move the log made, by hand or by a jump, asks for it. It is
  // asked after the paint that laid the rows out rather than during it — measured
  // while rendering, it made the page measure its own boxes inside every paint, and
  // the figure it gave fed a paint of its own. The guard keeps a paint that moved
  // nothing from asking for another.
  const [followsEnd, setFollowsEnd] = useState(true);

  useEffect(() => {
    const atEnd = logStandsAtEnd(renderer, pageRef, tailRef);
    setFollowsEnd((previous) => (previous === atEnd ? previous : atEnd));
  }, [renderer, pageRef, tailRef, jump.moves, rowCount, source]);

  return {
    source,
    stats,
    pointRows,
    revealAt,
    toEnd: jump.toEnd,
    followsEnd,
    onVisibleRange: jump.onVisibleRange,
  };
}

function jumpingIsOpen(
  mode: ComposerMode,
  askOpen: boolean,
  pointCount: number,
  rowCount: number,
): boolean {
  return mode.kind === "draft" && !askOpen && (pointCount > 1 || rowCount > 1);
}
