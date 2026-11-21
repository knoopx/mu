import { useMemo } from "react";
import {
  conversationStats,
  type ConversationStats,
} from "../lib/agent/turnStats";
import { useRunningClock } from "./useRunningClock";
import type { TranscriptItem } from "../lib/agent/transcriptState";

export function useSessionStats(
  items: readonly TranscriptItem[],
  running: boolean,
  sessionStart?: number,
  now?: number,
): ConversationStats | null {
  const tick = useRunningClock(running && now === undefined);
  const at = now ?? tick;
  return useMemo(
    () => conversationStats(items, { now: at, running }, sessionStart),
    [items, at, running, sessionStart],
  );
}
