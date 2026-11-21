import { useCallback } from "react";
import { host } from "../../registry";
import { agentToolNames, declaredToolNames } from "../lib/plugin/surfaces";
import { sessionActiveTools } from "../lib/agent/toolSelection";
import type { ChatSession } from "../lib/session/chatSession";
import type { ToolImage } from "../lib/agent/content";
import type { PromptImages } from "../components/composer/attachments";
import type { ThinkingLevel } from "../lib/agent/agentService";
import { errMsg } from "../lib/utils/errMsg";
import { resumeDoorOf } from "../lib/agent/runState";
import {
  navigateTree,
  promptSession,
  readySession,
  resumeRefusal,
  runBashLine,
  stoppedNotice,
  stoppedQueue,
  type BashRunSink,
  type ChatSessionEffects,
  type PromptDelivery,
  type TreeTarget,
} from "../lib/session/sessionCommands";

export interface ChatSessionCommandsOptions {
  session(): ChatSession | null;

  system(text: string): void;

  restore(): void;
  clearLog(): void;

  effects(): ChatSessionEffects;

  recordPrompt(text: string, images?: ToolImage[]): void;

  /** The log rows a command line moves through while it runs, and when it ends. */
  bashSink: BashRunSink;

  sessionStartedAt(at: number): void;
}

export type SessionOpening = "send" | "draft";

export interface ChatSessionCommands {
  send(
    text: string,
    images?: PromptImages,
    userImages?: ToolImage[],
    delivery?: PromptDelivery,
  ): void;

  runBash(command: string): void;

  /** Stops the command lines this window is running. */
  stopBash(): void;

  abort(): void;
  newSession(): void;

  newSessionWith(
    prompt: string,
    opening?: SessionOpening,
    tools?: readonly string[],
  ): void;
  resume(path: string, onDone?: () => void): void;
  setModel(ref: string): void;
  setThinking(level: ThinkingLevel): void;
  compact(): void;
  navigateTree(target: TreeTarget): void;

  resumeRun(asking: ResumeAsking): void;
}

export type ResumeAsking = "chord" | "key";

const newSessionActiveTools = (requested: readonly string[]): string[] =>
  sessionActiveTools(declaredToolNames(host()), agentToolNames(host()), requested);

function newSessionNotice(model: string): string {
  return model.length > 0
    ? `New session started · ${model}`
    : "New session started";
}

export function useChatSessionCommands(
  options: ChatSessionCommandsOptions,
): ChatSessionCommands {
  const {
    session,
    system,
    restore,
    clearLog,
    effects,
    recordPrompt,
    bashSink,
    sessionStartedAt,
  } = options;

  const send = useCallback(
    (
      text: string,
      images?: PromptImages,
      userImages?: ToolImage[],
      delivery?: PromptDelivery,
    ): void => {
      recordPrompt(text, userImages);
      const current = readySession(session(), system);
      if (current === null) return;
      promptSession(current, text, images, system, delivery);
    },
    [recordPrompt, session, system],
  );

  // The line opens its row in the log straight away and the output reaches that
  // row as the command writes it, so a long run is read while it runs.
  const runBash = useCallback(
    (command: string): void => {
      const current = readySession(session(), system);
      if (current === null) return;
      void runBashLine(current, bashSink, command, system);
    },
    [bashSink, session, system],
  );

  const stopBash = useCallback((): void => {
    const current = session();
    if (current === null) return;
    current.stopBash();
  }, [session]);

  // Stopping what runs means the agent's turn and any command line the window ran
  // through the shell band: both stand under the same press.
  const abort = useCallback((): void => {
    const current = session();
    if (current === null) return;
    const stopped = stoppedQueue(
      current.clearQueue(),
      effects().draftText?.() ?? "",
    );
    if (stopped.count > 0) {
      effects().composerText?.(stopped.text);
      effects().notify(stoppedNotice(stopped.count));
    }
    current.stopBash();
    void current.interrupt().catch(() => {});
  }, [effects, session]);

  const resumeRun = useCallback(
    (asking: ResumeAsking): void => {
      const current = readySession(session(), system);
      if (current === null) return;

      if (current.streaming()) return;
      const door = resumeDoorOf(current.stoppedRun());
      if (door === "none") {
        if (asking === "chord") system(resumeRefusal());
        return;
      }

      const going =
        door === "continue" ? current.resumeRun() : current.resumeNudge();
      void going.catch((err: unknown) =>
        system(`Continuation error: ${errMsg(err)}`),
      );
    },
    [session, system],
  );

  const resume = useCallback(
    async (path: string, onDone?: () => void): Promise<void> => {
      const current = readySession(session(), system);
      if (current === null) return;
      try {
        await current.resume(path);
        restore();
        effects().clearAttachments?.();
        sessionStartedAt(current.sessionStartTs(path) ?? Date.now());
        effects().revealLogEnd?.();
        effects().sessionsChanged?.();
        onDone?.();
      } catch (err: unknown) {
        system(`Resume error: ${errMsg(err)}`);
      }
    },
    [effects, restore, session, sessionStartedAt, system],
  );

  const replaceSession = useCallback(
    (landed?: (current: ChatSession) => void): void => {
      const current = readySession(session(), system);
      if (current === null) return;
      void current
        .newSession()
        .then(() => {
          clearLog();
          sessionStartedAt(Date.now());
          effects().revealLogEnd?.();
          effects().sessionsChanged?.();
          effects().notify(newSessionNotice(current.snapshot()?.model ?? ""));
          landed?.(current);
        })
        .catch((err: unknown) => system(`New session error: ${errMsg(err)}`));
    },
    [clearLog, effects, session, sessionStartedAt, system],
  );

  const newSession = useCallback((): void => {
    replaceSession();
  }, [replaceSession]);

  const newSessionWith = useCallback(
    (
      prompt: string,
      opening: SessionOpening = "send",
      tools?: readonly string[],
    ): void => {
      replaceSession((current) => {
        if (tools !== undefined && tools.length > 0)
          current.setActiveTools(newSessionActiveTools(tools));
        if (opening === "draft") {
          effects().composerText?.(prompt);
          return;
        }

        recordPrompt(prompt);
        promptSession(current, prompt, undefined, system);
      });
    },
    [effects, recordPrompt, replaceSession, system],
  );

  const setModel = useCallback(
    (ref: string): void => {
      const current = session();
      if (current === null) return;
      void current
        .setModel(ref)
        .catch((err: unknown) => system(`Model error: ${errMsg(err)}`));
    },
    [session, system],
  );

  const setThinking = useCallback(
    (level: ThinkingLevel): void => {
      session()?.setThinking(level);
    },
    [session],
  );

  const compact = useCallback((): void => {
    const current = session();
    if (current === null) return;
    void current
      .compact()
      .catch((err: unknown) => system(`Compact error: ${errMsg(err)}`));
  }, [session, system]);

  const jumpTo = useCallback(
    (target: TreeTarget): void => {
      const current = readySession(session(), system);
      if (current === null) return;
      if (target.leaf === true) {
        effects().notify("Already at this point in the session");
        return;
      }
      void navigateTree(current, target, {
        restore,
        composerText: (text) => effects().composerText?.(text),
        composerImages: (images) => effects().composerImages?.(images),
        notify: (message) => effects().notify(message),
        system,
      });
    },
    [effects, restore, session, system],
  );

  return {
    send,
    runBash,
    stopBash,
    abort,
    newSession,
    newSessionWith,
    resume,
    resumeRun,
    setModel,
    setThinking,
    compact,
    navigateTree: jumpTo,
  };
}
