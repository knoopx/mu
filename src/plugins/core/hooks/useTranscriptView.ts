import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { answerEndReading, endStandingAtRest } from "../lib/ui/endReading";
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
  // The count is a figure of the rows, and the rows turn with every piece of an
  // answer: counted afresh on every paint it walked the whole log for a figure
  // the log had not moved since the last paint. Kept with the rows it counts.
  const rowCount = useMemo(() => transcriptRowCount(source), [source]);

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
  //
  // A piece of an answer arriving does not ask for it either. The piece repaints
  // the row that is answering and moves no row, so the probe is read while the
  // list is still laying the log out under it, and comes back short of the page's
  // end. That figure hides the affordance for standing at the end again — and the
  // affordance is a box of its own, so drawing it moves the very boxes the next
  // reading is taken off, and the two trade places on every piece until React
  // stops it. What moves the log is what asks: a row arriving, and a move.
  const [followsEnd, setFollowsEnd] = useState(true);
  // The chip stands where the log's end stands, and the chip is a box of its own:
  // drawing or hiding it moves the very boxes the next reading is taken off. The
  // weighing of a reading against the chip it changes lives in `answerEndReading`,
  // which answers a change once and skips the chip's own move in answer.
  const standing = useRef(endStandingAtRest());

  useEffect(() => {
    const turn = answerEndReading(standing.current, () =>
      logStandsAtEnd(renderer, pageRef, tailRef),
    );
    standing.current = turn.standing;
    if (turn.answer !== null) setFollowsEnd(turn.answer);
  }, [renderer, pageRef, tailRef, jump.moves, rowCount]);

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
