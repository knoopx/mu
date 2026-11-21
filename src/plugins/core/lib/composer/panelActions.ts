import { resolve } from "node:path";
import type { ToastFn } from "adwaita-gpuix";
import { truncateToWidth } from "../../../../utils/truncate";
import { host } from "../../../registry";
import {
  commandByName,
  panelDeleteFor,
  paneServicesOf,
  panelOwnsPane,
  panelPickFor,
} from "../plugin/surfaces";
import {
  accentOfThemeRow,
  parseInvocation,
  schemeOfThemeRow,
} from "../theme/themeRows";
import {
  ascendMode,
  draftMode,
  panelDescendedFrom,
  panelTarget,
  pickMode,
  transition,
  type ComposerMode,
  type ComposerTarget,
  type PickIntent,
} from "./mode";
import type { PanelPickActions } from "../plugin/manifest";
import { applyCompletion } from "./pathCompletion";
import { asThinkingLevel } from "./options";
import type { ComposerPanelRow } from "../../components/composer/Composer";
import type { ThemePanelState } from "../../hooks/useThemePanel";
import type { SessionDeleteResult, ThinkingLevel } from "../agent/agentService";
import type { FileDeleteResult } from "../files/deleteFile";
import {
  openNotice,
  type FileOpenResult,
  type OpenTarget,
} from "../files/openFile";

export interface ComposerActionContext {
  mode: ComposerMode;
  toast: ToastFn;

  setInput(text: string): void;
  appendInput(text: string): void;
  setMode(mode: ComposerMode): void;

  themePanel: ThemePanelState;
  runCommand(name: string): void;

  system(text: string): void;
  setModel(ref: string): void;
  setThinking(level: ThinkingLevel): void;
  resumeSession(path: string, done: () => void): void;

  panelState: ReadonlyMap<ComposerTarget, unknown>;
}

function pickThemeRow(row: ComposerPanelRow, a: ComposerActionContext): void {
  a.setMode(draftMode());
  if (a.mode.kind === "pick" && a.mode.target === "accent") {
    const accent = accentOfThemeRow(row);
    if (accent !== undefined) a.toast(a.themePanel.applyAccent(accent));
    return;
  }
  const scheme = schemeOfThemeRow(row);
  if (scheme !== null) a.toast(a.themePanel.applyScheme(scheme));
}

function pickCommandRow(row: ComposerPanelRow, a: ComposerActionContext): void {
  if (row.kind !== "command") return;

  const to = commandByName(host(), row.name)?.target ?? null;
  if (to !== null) {
    a.setMode(pickMode(to));
    return;
  }
  a.setMode(draftMode());
  a.runCommand(row.name);
}

function answerActions(
  a: {
    mode: ComposerMode;
    setMode(mode: ComposerMode): void;
    toast: ToastFn;
    panelState: ReadonlyMap<ComposerTarget, unknown>;
  },
  intent: PickIntent,
): PanelPickActions {
  return {
    toast: a.toast,
    close: () => a.setMode(ascendMode(a.mode)),
    intent,
    paneServices: paneServicesOf(
      host(),
      panelDescendedFrom(a.mode)?.target ?? null,
      a.panelState,
    ),
  };
}

function pickPanelRow(
  row: ComposerPanelRow,
  a: ComposerActionContext,
  intent: PickIntent,
): void {
  if (row.kind !== "option") return;
  if (a.mode.kind !== "pick") return;
  switch (a.mode.target) {
    case "model":
      a.setModel(row.key);
      a.setMode(draftMode());
      break;
    case "thinking":
      a.setThinking(asThinkingLevel(row.key));
      a.setMode(draftMode());
      break;
    case "session":
      a.resumeSession(row.key, () => a.setMode(draftMode()));
      break;
    case "file":
      a.appendInput(row.label);
      a.setMode(draftMode());
      break;
    case "path": {
      const done = applyCompletion(a.mode.query, row.key);
      a.setInput(done.text);
      const completes = done.isDirectory && intent === "complete";
      a.setMode(completes ? pickMode("path", done.query) : draftMode());
      break;
    }
    case "userMessageHistory":
      a.setInput(row.key);
      a.setMode(draftMode());
      break;
    default: {
      const pick = panelPickFor(host(), a.mode.target);
      if (pick === undefined) return;

      pick(row, a.panelState.get(a.mode.target), answerActions(a, intent));
      break;
    }
  }
}

export function descendIntoPanel(
  target: ComposerTarget,
  a: { mode: ComposerMode; setMode(mode: ComposerMode): void },
): void {
  const standing = panelTarget(a.mode);
  if (panelOwnsPane(host(), target, standing) === false) return;
  a.setMode(transition(a.mode, { type: "descend", target }));
}

export function pickComposerRow(
  row: ComposerPanelRow,
  a: ComposerActionContext,
  intent: PickIntent,
): void {
  if (row.kind === "theme") {
    pickThemeRow(row, a);
    return;
  }
  if (row.kind === "command") {
    pickCommandRow(row, a);
    return;
  }
  pickPanelRow(row, a, intent);
}

export interface ChatCommandContext {
  setMode(mode: ComposerMode): void;

  /** Sends the words to the agent as its own turn. */
  sendInstruction(text: string): void;

  compact(): void;
  newSession(): void;
  system(text: string): void;
  toast: ToastFn;

  runBash(command: string): void;
}

export function runChatCommand(name: string, a: ChatCommandContext): void {
  const command = commandByName(host(), name);
  const target = command?.target;
  if (target !== undefined) {
    a.setMode(pickMode(target));
    return;
  }

  const instruction = command?.instruction;
  if (instruction !== undefined) {
    a.sendInstruction(instruction);
    return;
  }

  const run = command?.run;
  if (run !== undefined) {
    a.runBash(run);
    return;
  }

  const act = command?.act;
  if (act !== undefined) {
    act(a.toast);
    return;
  }
  if (name === "compact") {
    a.compact();
    return;
  }
  if (name === "new") {
    a.newSession();
    return;
  }
  a.system("Unknown command");
}

export interface ThemeSubmitContext {
  toast: ToastFn;
  system(text: string): void;
  setMode(mode: ComposerMode): void;
  themePanel: ThemePanelState;
}

export function submitThemeCommand(
  text: string,
  a: ThemeSubmitContext,
): boolean {
  const command = a.themePanel.command(text);
  if (command === null) return false;
  if (command.kind === "open") {
    if (command.message !== undefined) a.system(command.message);
    const theme = parseInvocation("theme", text) !== null;
    a.setMode(pickMode(theme ? "theme" : "accent"));
    return true;
  }
  a.toast(
    command.kind === "scheme"
      ? a.themePanel.applyScheme(command.scheme)
      : a.themePanel.applyAccent(command.accent),
  );
  return true;
}

export interface DeleteSessionContext {
  toast: ToastFn;

  openSessionFile(): string | undefined;
  removeSession(path: string): SessionDeleteResult;
}

export interface DeleteFileContext {
  toast: ToastFn;

  removeFile(path: string): FileDeleteResult;
}

export interface OpenFileContext {
  toast: ToastFn;

  openFile(path: string): Promise<FileOpenResult>;

  editFile(path: string): Promise<FileOpenResult>;
}

export type PanelDeleteContext = DeleteSessionContext &
  DeleteFileContext & {
    mode: ComposerMode;
    setMode(mode: ComposerMode): void;

    panelState: ReadonlyMap<ComposerTarget, unknown>;
  };

export const toastPress =
  <S>(say: (state: S, key: string) => string) =>
  (
    row: { key: string },
    state: S,
    actions: { toast(message: string): void },
  ): void => {
    actions.toast(say(state, row.key));
  };

function deleteFailed(a: { toast: ToastFn }, error?: string): void {
  a.toast(`Delete failed: ${error ?? "unknown error"}`, {
    type: "destructive",
  });
}

const rowName = (row: { label: string }): string =>
  truncateToWidth(row.label, 48);

function deleteSessionRow(
  row: ComposerPanelRow,
  a: DeleteSessionContext,
): void {
  if (row.kind !== "option") return;
  const name = rowName(row);
  const open = a.openSessionFile();
  if (open !== undefined && resolve(open) === resolve(row.key)) {
    a.toast("Cannot delete the session that is open", { type: "warning" });
    return;
  }
  const result = a.removeSession(row.key);
  if (!result.ok) {
    deleteFailed(a, result.error);
    return;
  }
  a.toast(
    result.method === "trash"
      ? `Session moved to trash · ${name}`
      : `Session deleted · ${name}`,
  );
}

function deleteFileRow(row: ComposerPanelRow, a: DeleteFileContext): void {
  if (row.kind !== "option") return;
  const result = a.removeFile(row.key);
  if (!result.ok) {
    deleteFailed(a, result.error);
    return;
  }
  a.toast(`File deleted · ${rowName(row)}`);
}

export function deletePanelRow(
  row: ComposerPanelRow,
  a: PanelDeleteContext,
): void {
  if (a.mode.kind !== "pick") return;

  const own = panelDeleteFor(host(), a.mode.target);
  if (own !== undefined) {
    own(row, a.panelState.get(a.mode.target), answerActions(a, "commit"));
    return;
  }
  if (a.mode.target === "session") {
    deleteSessionRow(row, a);
    return;
  }
  if (a.mode.target === "file") deleteFileRow(row, a);
}

function handFileRow(
  row: ComposerPanelRow,
  take: (path: string) => Promise<FileOpenResult>,
  a: OpenFileContext,
  target: OpenTarget,
): void {
  if (row.kind !== "option") return;
  const name = rowName(row);
  void take(row.key).then((result) => {
    const notice = openNotice(result, name, target);
    a.toast(notice.message, { type: notice.type });
  });
}

export type PanelOpenContext = OpenFileContext & {
  mode: ComposerMode;
};

export function openPanelRow(row: ComposerPanelRow, a: PanelOpenContext): void {
  if (a.mode.kind !== "pick") return;
  if (a.mode.target === "file") handFileRow(row, a.openFile, a, "default app");
}

export function editPanelRow(row: ComposerPanelRow, a: PanelOpenContext): void {
  if (a.mode.kind !== "pick") return;
  if (a.mode.target === "file") handFileRow(row, a.editFile, a, "editor");
}
