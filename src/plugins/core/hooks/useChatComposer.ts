import type { ToastFn } from "adwaita-gpuix";
import {
  attachmentImages,
  type ComposerAttachment,
} from "../components/composer/attachments";
import type { ComposerPanelRow } from "../components/composer/Composer";
import {
  draftMode,
  pickMode,
  type ComposerTarget,
  type PickIntent,
} from "../lib/composer/mode";
import {
  deletePanelRow,
  descendIntoPanel,
  editPanelRow,
  openPanelRow,
  pickComposerRow,
  runChatCommand,
  submitThemeCommand,
  type ComposerActionContext,
} from "../lib/composer/panelActions";
import { host } from "../../registry";
import { submitComposerDraft } from "../lib/composer/composeSubmit";
import { draftIsBlank } from "../lib/composer/fieldRows";
import { pathTokenOf, stripTrailingTab } from "../lib/composer/pathCompletion";
import type { ToolImage } from "../lib/agent/content";
import type { SessionDeleteResult } from "../lib/agent/agentService";
import type { FileDeleteResult } from "../lib/files/deleteFile";
import type { FileOpenResult } from "../lib/files/openFile";
import type { ChatSession } from "../lib/session/chatSession";
import type { PromptDelivery } from "../lib/session/sessionCommands";
import { useClipboardPaste } from "./useClipboardPaste";
import type { ComposerState } from "./useComposerState";
import type { ChatSessionState } from "./useChatSession";
import type { ThemePanelState } from "./useThemePanel";

const NO_PANEL_STATE: ReadonlyMap<ComposerTarget, unknown> = new Map();

export interface ChatComposerOptions {
  toast: ToastFn;

  chat: ChatSessionState;

  themePanel: ThemePanelState;

  session: ChatSession | null;

  removeSession(path: string): SessionDeleteResult;

  removeFile(path: string): FileDeleteResult;

  openFile(path: string): Promise<FileOpenResult>;

  editFile(path: string): Promise<FileOpenResult>;

  composer: ComposerState;

  revealLogEnd?(): void;
}

export interface ChatComposerActions {
  actions: ComposerActionContext;

  /**
   * Enter in the composer. A draft composer hands its line to the panel that
   * stands it; every other line is a prompt.
   */
  onSubmit(
    value: string,
    panelState?: ReadonlyMap<ComposerTarget, unknown>,
  ): void;

  onFollowUp(): void;

  pickRow(
    row: ComposerPanelRow,
    intent: PickIntent,
    panelState: ReadonlyMap<ComposerTarget, unknown>,
  ): void;

  pickText(text: string): void;

  completePath(): void;

  deleteRow(
    row: ComposerPanelRow,
    panelState: ReadonlyMap<ComposerTarget, unknown>,
  ): void;

  openRow(row: ComposerPanelRow): void;

  editRow(row: ComposerPanelRow): void;

  runCommand(name: string): void;

  startNewSession(): void;

  sendInstruction(text: string): void;

  /** Runs a command line through the session, so its answer lands in the log. */
  runBash(command: string): void;

  clearQuery(): void;

  descend(target: ComposerTarget): void;

  onHistory(): void;

  paste(): void;

  pasting: boolean;
}

// The command list answers the name it holds, and nothing else: the words go to
// the agent as they stand, never as a line to be expanded.
const commandName = (text: string): string => text.trim().split(/\s+/)[0] ?? "";

export function useChatComposer(
  opts: ChatComposerOptions,
): ChatComposerActions {
  const {
    toast,
    chat,
    themePanel,
    session,
    removeSession,
    removeFile,
    openFile,
    editFile,
    composer,
    revealLogEnd,
  } = opts;
  const {
    input,
    setInput,
    attachments,
    setAttachments,
    mode,
    setMode,
    clearComposer,
    appendPath,
  } = composer;

  const startNewSession = (): void => {
    setMode(draftMode());
    chat.newSession();
  };

  const sendInstruction = (text: string): void => {
    if (text.trim().length === 0) return;
    revealLogEnd?.();
    chat.send(text);
  };

  const runBash = (command: string): void => {
    if (command.trim().length === 0) return;
    revealLogEnd?.();
    chat.runBash(command);
  };

  const runCommand = (name: string): void =>
    runChatCommand(name, {
      setMode,
      sendInstruction,
      compact: chat.compact,
      newSession: startNewSession,
      system: chat.system,
      toast,
      runBash,
    });

  const actions: ComposerActionContext = {
    panelState: NO_PANEL_STATE,
    mode,
    toast,
    setInput: (text) => setInput(text),
    appendInput: appendPath,
    setMode,
    themePanel,
    runCommand,
    system: chat.system,
    setModel: chat.setModel,
    setThinking: chat.setThinking,
    resumeSession: chat.resume,
  };

  const pickText = (text: string): void => {
    appendPath(text);
    setMode(draftMode());
  };

  const completePath = (): void => {
    const draft = stripTrailingTab(input);
    if (draft !== input) setInput(draft);
    if (pathTokenOf(draft) === null) return;
    setMode(pickMode("path", draft));
  };

  const submitDraft = (
    value: string,
    delivery: PromptDelivery,
    panelState: ReadonlyMap<ComposerTarget, unknown> = NO_PANEL_STATE,
  ): void => {
    if (mode.kind === "compose") {
      submitComposerDraft(mode.target, value, {
        host: host(),
        mode,
        panelState,
        toast,
        setMode,
      });
      return;
    }

    if (draftIsBlank(value) && attachments.length === 0) {
      chat.resumeRun(delivery === "followUp" ? "chord" : "key");
      return;
    }

    const text = value.trim();
    const images = attachmentImages(attachments);
    const userImages: ToolImage[] = attachments.map((attachment) => ({
      src: attachment.src,
      mimeType: attachment.mimeType,
      bytes: attachment.bytes,
    }));
    clearComposer();
    setMode(draftMode());
    revealLogEnd?.();

    if (submitThemeCommand(text, actions)) return;
    if (mode.kind === "commands") {
      runCommand(commandName(text));
      return;
    }
    chat.send(text, images, userImages, delivery);
  };

  const onSubmit = (
    value: string,
    panelState?: ReadonlyMap<ComposerTarget, unknown>,
  ): void => submitDraft(value, "steer", panelState);

  const onFollowUp = (): void => submitDraft(input, "followUp");

  const pickRow = (
    row: ComposerPanelRow,
    intent: PickIntent,
    panelState: ReadonlyMap<ComposerTarget, unknown>,
  ): void => pickComposerRow(row, { ...actions, panelState }, intent);

  const deleteRow = (
    row: ComposerPanelRow,
    panelState: ReadonlyMap<ComposerTarget, unknown>,
  ): void =>
    deletePanelRow(row, {
      toast,
      mode,
      setMode,
      panelState,
      openSessionFile: () => session?.sessionFile(),
      removeSession,
      removeFile,
    });

  const openRow = (row: ComposerPanelRow): void =>
    openPanelRow(row, { toast, mode, openFile, editFile });

  const editRow = (row: ComposerPanelRow): void =>
    editPanelRow(row, { toast, mode, openFile, editFile });

  const clearQuery = (): void => {
    setInput("");
    if (mode.kind !== "draft") setMode({ ...mode, query: "" });
  };

  const descend = (target: ComposerTarget): void =>
    descendIntoPanel(target, { mode, setMode });

  const onHistory = (): void => setMode(pickMode("tree"));

  const { paste, pasting } = useClipboardPaste({
    attach: (attachment: ComposerAttachment) =>
      setAttachments((prev) => [...prev, attachment]),
    appendText: (text: string) =>
      setInput((prev) =>
        prev.length === 0
          ? text
          : `${prev}${/\s$/.test(prev) ? "" : " "}${text}`,
      ),
    notify: (message: string, type?: "warning") =>
      toast(message, type === "warning" ? { type: "warning" } : undefined),
    system: chat.system,
  });

  return {
    actions,
    onSubmit,
    onFollowUp,
    pickRow,
    pickText,
    completePath,
    deleteRow,
    openRow,
    editRow,
    runCommand,
    startNewSession,
    sendInstruction,
    runBash,
    clearQuery,
    descend,
    onHistory,
    paste,
    pasting,
  };
}
