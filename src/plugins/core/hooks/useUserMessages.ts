import { useMemo, useRef } from "react";
import {
  mergeUserMessages,
  useUserMessageHistory,
  userMessagesFromTranscript,
  type UserMessage,
} from "../lib/composer/userMessageHistory";
import { sharedPrefixOf } from "../lib/utils/sharedPrefix";
import type { TranscriptItem } from "../lib/agent/transcriptState";

export interface UserMessagesState {
  messages: readonly UserMessage[];
  loading: boolean;
  error: string | null;

  reload(): void;
}

/** What the last walk over the log kept: the rows it read, and the messages they gave. */
export interface HeldUserMessages {
  items: readonly TranscriptItem[];
  lastUserAt: number;
  session: string;
  messages: UserMessage[];
}

/** The last row that asked something, so a walk can say whether one arrived. */
function lastUserRowOf(items: readonly TranscriptItem[]): number {
  for (let at = items.length - 1; at >= 0; at -= 1) if (items[at]?.kind === "user") return at;
  return -1;
}

/**
 * The messages the log's own rows give, kept across walks while no row that
 * asked something has arrived.
 *
 * A streaming answer turns the log between every pair of tokens, and a walk
 * that re-asked for the messages on every turn rebuilt the history the band
 * feeds per token. The walk starts where the last walk and this one part, and
 * reads only the rows below it: every row that asked something above the
 * parting is a row both walks already read, and a user row arrived since is a
 * row below it.
 */
export function heldUserMessages(
  held: HeldUserMessages | null,
  items: readonly TranscriptItem[],
  sessionName: string,
): { messages: UserMessage[]; held: HeldUserMessages } {
  if (held !== null && held.session === sessionName) {
    const kept = sharedPrefixOf(held.items, items);
    if (kept > held.lastUserAt) {
      // Every row that asked something stands above the parting. Only the rows
      // at and below it can carry a message the answer did not have.
      let arrived = false;
      for (let at = kept; at < items.length; at += 1)
        if (items[at]?.kind === "user") {
          arrived = true;
          break;
        }
      if (!arrived) return { messages: held.messages, held };
    }
  }
  const messages = userMessagesFromTranscript(items, sessionName);
  return {
    messages,
    held: { items, lastUserAt: lastUserRowOf(items), session: sessionName, messages },
  };
}

export function useUserMessages(
  cwd: string,
  active: boolean,
  items: readonly TranscriptItem[],
  sessionName: string,
): UserMessagesState {
  const folder = useUserMessageHistory(cwd, active);
  const heldRef = useRef<HeldUserMessages | null>(null);
  const transcriptMessages = useMemo(() => {
    const walked = heldUserMessages(heldRef.current, items, sessionName);
    heldRef.current = walked.held;
    return walked.messages;
  }, [items, sessionName]);
  const messages = useMemo<readonly UserMessage[]>(
    () => mergeUserMessages([folder.messages, transcriptMessages]),
    [folder.messages, transcriptMessages],
  );
  // One object for one set of messages: the panels keep it, and a fresh one on
  // every paint says the history moved when it did not.
  return useMemo(
    () => ({
      messages,
      loading: folder.loading,
      error: folder.error,
      reload: folder.reload,
    }),
    [messages, folder.loading, folder.error, folder.reload],
  );
}
