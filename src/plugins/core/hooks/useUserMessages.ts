import { useMemo } from "react";
import {
  mergeUserMessages,
  useUserMessageHistory,
  userMessagesFromTranscript,
  type UserMessage,
} from "../lib/composer/userMessageHistory";
import type { TranscriptItem } from "../lib/agent/transcriptState";

export interface UserMessagesState {
  messages: readonly UserMessage[];
  loading: boolean;
  error: string | null;

  reload(): void;
}

export function useUserMessages(
  cwd: string,
  active: boolean,
  items: readonly TranscriptItem[],
  sessionName: string,
): UserMessagesState {
  const folder = useUserMessageHistory(cwd, active);
  const messages = useMemo<readonly UserMessage[]>(
    () =>
      mergeUserMessages([
        folder.messages,
        userMessagesFromTranscript(items, sessionName),
      ]),
    [folder.messages, items, sessionName],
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
