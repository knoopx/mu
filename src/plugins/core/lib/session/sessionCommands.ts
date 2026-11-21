import type { ChatSession } from "./chatSession";
import type { PromptImages } from "../../components/composer/attachments";
import type { ImageBlock } from "../agent/content";
import type { BashRun } from "../agent/agentService";
import { errMsg } from "../utils/errMsg";
import { terminalChunkCleaner } from "../../../../utils/strip";

const NOT_READY = "Agent not ready — try again in a moment";

export interface ChatSessionEffects {
  notify(message: string): void;
  composerText?(text: string): void;

  draftText?(): string;

  composerImages?(images: ImageBlock[]): void;
  clearAttachments?(): void;

  revealLogEnd?(): void;
  sessionsChanged?(): void;
}

export interface TreeTarget {
  id: string;
  leaf?: boolean;
}

export function readySession(
  current: ChatSession | null,
  system: (text: string) => void,
): ChatSession | null {
  if (current === null) system(NOT_READY);
  return current;
}

export type PromptDelivery = "steer" | "followUp";

export function promptSession(
  session: ChatSession,
  text: string,
  images: PromptImages | undefined,
  system: (text: string) => void,
  delivery: PromptDelivery = "steer",
): void {
  void session
    .send(text, images, session.streaming() ? delivery : undefined)
    .catch((err: unknown) => system(`Prompt error: ${errMsg(err)}`));
}

export interface WaitingMessages {
  steering: string[];
  followUp: string[];
}

export function stoppedQueue(
  waiting: WaitingMessages,
  draft: string,
): { text: string; count: number } {
  const held = [...waiting.steering, ...waiting.followUp].filter(
    (text) => text.trim().length > 0,
  );
  if (held.length === 0) return { text: draft, count: 0 };
  if (draft.trim().length === 0)
    return { text: held.join("\n\n"), count: held.length };
  return {
    text: `${held.join("\n\n")}\n\n${draft}`,
    count: held.length,
  };
}

export function resumeRefusal(): string {
  return "Nothing to resume — this conversation has not been asked for anything yet";
}

export function stoppedNotice(count: number): string {
  return count === 1
    ? "Stopped — the waiting message is back in the composer"
    : `Stopped — its ${String(count)} waiting messages are back in the composer`;
}

/**
 * Where a command line run outside the agent goes while it runs.
 *
 * `start` opens the row in the log and answers the id its pieces carry, so lines
 * running at once keep their output apart.
 */
export interface BashRunSink {
  start(command: string): string;

  append(id: string, piece: string): void;

  finish(id: string, run: BashRun): void;
}

/**
 * Runs one command line and lets its answer reach the log as the command writes
 * it: the row stands while the line runs, grows with every piece the command
 * wrote, and closes with the code it came back with — or with the fact that it
 * was stopped before it ended.
 *
 * What the command wrote goes through the terminal cleaner on the way, so no row
 * ever draws an escape sequence, however the output happened to be cut up.
 */
export function runBashLine(
  session: ChatSession,
  sink: BashRunSink,
  command: string,
  system: (text: string) => void,
): Promise<void> {
  const id = sink.start(command);
  const cleaner = terminalChunkCleaner();

  const close = (run: BashRun): void => {
    const rest = cleaner.flush();
    if (rest !== "") sink.append(id, rest);
    sink.finish(id, run);
  };

  return session
    .runBash(command, (chunk) => {
      const piece = cleaner.push(chunk);
      if (piece !== "") sink.append(id, piece);
    })
    .then((run) => {
      close(run);
    })
    .catch((err: unknown) => {
      // The line broke rather than answered: the row keeps what it gathered and
      // says what happened.
      close({ command, output: "", exitCode: undefined, stopped: true });
      system(`Command failed: ${errMsg(err)}`);
    });
}

export interface TreeHandles {
  restore(): void;
  composerText(text: string): void;
  composerImages(images: ImageBlock[]): void;
  notify(message: string): void;
  system(text: string): void;
}

function jumpedNotice(words: boolean, pictures: number): string {
  if (!words && pictures === 0) return "Jumped back to that point";
  if (!words)
    return pictures === 1
      ? "Jumped back — the picture is back in the composer"
      : `Jumped back — its ${String(pictures)} pictures are back in the composer`;
  if (pictures === 0)
    return "Jumped back — the message is back in the composer";
  const withPictures =
    pictures === 1 ? "its picture" : `its ${String(pictures)} pictures`;
  return `Jumped back — the message and ${withPictures} are back in the composer`;
}

export async function navigateTree(
  session: ChatSession,
  target: TreeTarget,
  handles: TreeHandles,
): Promise<void> {
  try {
    if (session.streaming()) await session.interrupt().catch(() => {});

    const images = session.entryImages(target.id);
    const result = await session.navigateTree(target.id);
    if (result.cancelled) {
      handles.notify("Navigation cancelled");
      return;
    }
    handles.restore();
    const words =
      typeof result.editorText === "string" &&
      result.editorText.trim().length > 0
        ? result.editorText
        : undefined;
    if (words !== undefined) handles.composerText(words);

    if (images.length > 0) handles.composerImages(images);
    handles.notify(jumpedNotice(words !== undefined, images.length));
  } catch (err: unknown) {
    handles.system(`History navigation error: ${errMsg(err)}`);
  }
}
