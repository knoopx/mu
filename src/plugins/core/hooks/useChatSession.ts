import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AgentSessionEvent } from "@earendil-works/pi-coding-agent";
import { openChatSession, type ChatSession } from "../lib/session/chatSession";
import { mapEvent } from "../lib/agent/eventMapper";
import type { MapEventContext } from "../lib/agent/eventHandlers";
import {
  nextItemId,
  useTranscriptState,
  type TranscriptAction,
  type TranscriptItem,
} from "../lib/agent/transcriptState";
import { errMsg } from "../lib/utils/errMsg";
import { createDeltaCoalescer } from "../lib/agent/deltaCoalescer";
import type {
  BashRunSink,
  ChatSessionEffects,
} from "../lib/session/sessionCommands";
import {
  useChatSessionCommands,
  type ChatSessionCommands,
} from "./useChatSessionCommands";

export interface ChatSessionState extends ChatSessionCommands {
  items: TranscriptItem[];
  isStreaming: boolean;
  ready: boolean;
  session: ChatSession | null;
  sessionStart: number | undefined;
  dispatch: (action: TranscriptAction) => void;
  system(text: string): void;
}

export function useChatSession(
  cwd: string,
  open: () => Promise<ChatSession> = () => openChatSession(cwd),
  effects: ChatSessionEffects = { notify: () => {} },
): ChatSessionState {
  const { items, isStreaming, dispatch } = useTranscriptState();
  // A stream answers in tokens, and a log that moved for every token walked its
  // whole height once per token. Every action of the log passes through here:
  // the pieces of one burst gather and move the log once per window, and
  // anything else moves it now, behind whatever has gathered, so the order of
  // the log never changes.
  const coalescer = useMemo(() => createDeltaCoalescer(dispatch), [dispatch]);
  const [session, setSession] = useState<ChatSession | null>(null);
  const [sessionStreaming, setSessionStreaming] = useState(false);
  const [ready, setReady] = useState(false);
  const [sessionStart, setSessionStart] = useState<number | undefined>(
    undefined,
  );

  const sessionRef = useRef<ChatSession | null>(null);
  const effectsRef = useRef(effects);
  effectsRef.current = effects;

  const system = useCallback(
    (text: string): void => {
      coalescer.push({ type: "system", text });
    },
    [coalescer],
  );

  // The path one command line moves the log through: a row opens when the line
  // starts, the output the command writes lands on that row, and the answer the
  // line gave closes it. The id the row was opened with ties the pieces to it, so
  // two lines running at once keep their output apart.
  const bashSink = useMemo<BashRunSink>(
    () => ({
      start: (command: string): string => {
        const id = nextItemId("bash");
        coalescer.push({ type: "bash_start", id, command, ts: Date.now() });
        return id;
      },

      append: (id: string, piece: string): void =>
        coalescer.push({ type: "bash_delta", id, delta: piece }),

      finish: (id: string, run) =>
        coalescer.push({
          type: "bash_end",
          id,
          command: run.command,
          output: run.output,
          ...(run.exitCode === undefined ? {} : { exitCode: run.exitCode }),
          ...(run.stopped === true ? { stopped: true } : {}),
          ts: Date.now(),
        }),
    }),
    [coalescer],
  );

  const restore = useCallback((): void => {
    const current = sessionRef.current;
    if (current === null) return;
    coalescer.push({ type: "restore", items: current.transcript() });
    coalescer.push({ type: "settled", aborted: false });
  }, [coalescer]);

  const commands = useChatSessionCommands({
    session: () => sessionRef.current,
    system,
    restore,
    clearLog: () => {
      coalescer.push({ type: "clear" });
      coalescer.push({ type: "settled", aborted: false });
    },
    effects: () => effectsRef.current,
    recordPrompt: (text, images) =>
      coalescer.push({
        type: "user",
        text,
        ts: Date.now(),
        ...(images === undefined || images.length === 0 ? {} : { images }),
      }),
    bashSink,
    sessionStartedAt: setSessionStart,
  });

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const mapCtx: MapEventContext = {};
    open()
      .then((next) => {
        if (cancelled) {
          void next.dispose();
          return;
        }
        sessionRef.current = next;
        coalescer.push({ type: "restore", items: next.transcript() });
        setSessionStreaming(next.streaming());
        unsubscribe = next.subscribe((event: AgentSessionEvent) => {
          for (const action of mapEvent(event, mapCtx)) coalescer.push(action);
        });
        setSession(next);
        setSessionStart(Date.now());
        setReady(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) system(`Agent session failed to start: ${errMsg(err)}`);
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
      coalescer.dispose();
      const current = sessionRef.current;
      sessionRef.current = null;
      setSession(null);
      setReady(false);
      if (current) void current.dispose();
    };
  }, []);

  return {
    items,
    isStreaming: isStreaming || sessionStreaming,
    ready,
    session,
    sessionStart,
    dispatch: coalescer.push,
    system,
    ...commands,
  };
}
