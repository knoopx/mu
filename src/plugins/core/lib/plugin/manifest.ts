import type {
  AgentToolResult,
  PromptTemplate,
  ToolDefinition,
} from "@earendil-works/pi-coding-agent";
import type { EventPayload } from "@gpuix/native";
import type { Shortcut } from "adwaita-gpuix/shortcuts";
import type { ToastFn } from "adwaita-gpuix";
import type { IconName } from "adwaita-gpuix";
import type { Static, TSchema } from "typebox";
import type { NuCall, NuParam } from "../../nu/commands/api";
import type { NuValue } from "../../nu/lib/values";
import type { ToolRowCell } from "../ui/toolRowPaint";
import type { FileListState } from "../../hooks/useFileList";
import type {
  ComposerEvent,
  ComposerTarget,
  PickIntent,
} from "../composer/mode";
import type { ComposerPanelData } from "../composer/panelData";
import type { BandCursor } from "../composer/panelCursor";
import type {
  ComposerPanelRow,
  ComposerPanelStatusSpec,
  ComposerPreviewSpec,
} from "../../components/composer/Composer";
import type { ToolTranscriptItem } from "../agent/transcriptState";
import type { ToolBandTone } from "../ui/transcriptLayout";
import type { JSX, ReactNode } from "react";
import type { PluginApi } from "./host";

export const NO_PREVIEW = Symbol("the header states nothing beyond its name");

/**
 * One command, as the plugin that owns it declares it: the command api itself —
 * the same api the regular built-in nu commands implement. A command names
 * itself, states itself in its own words, states its parameters the way Nushell
 * states them, and runs: `run` takes the call and answers a value, and that
 * value is what crosses the pipe. The pi surface a session needs — a parameters
 * schema and an `execute` — is derived from this at the seam that hands it over,
 * so a command is written once, in command words, and no translation reads its
 * answer.
 *
 * It is not a callable the model is handed: the `exposure`, `namespace`,
 * `defaultActive` and `prepareLoadout` a pi tool uses to say how the model
 * reaches it are not part of a command, because a command is not reached that
 * way. It is run — by `nu`, in a snippet, or by the app itself.
 */
export interface CommandApi {
  name: string;
  icon: IconName;
  label?: string;
  description?: string;
  promptSnippet?: string;
  promptGuidelines?: readonly string[];
  executionMode?: "sequential" | "parallel";
  /** The parameters, stated the way Nushell states them: `help <name>` and the run read them. */
  params?: readonly NuParam[];
  /** The run: the call in, the value out. The signature a built-in answers with. */
  run(call: NuCall): NuValue | Promise<NuValue>;
}

/**
 * One command, as the plugin that owns it declares it.
 *
 * A command names itself, states itself in its own words, declares its own
 * parameters and runs itself. It is not a callable the model is handed: the
 * `exposure`, `namespace`, `defaultActive` and `prepareLoadout` a pi tool uses to
 * say how the model reaches it are not part of a command, because a command is not
 * reached that way. It is run — by `nu`, in a snippet, or by the app itself — and
 * the shape below is what running it needs, nothing more.
 */
export interface Command<
  TParams extends TSchema = any,
  TDetails = any,
  TState = any,
> extends Omit<
    ToolDefinition<TParams, TDetails, TState>,
    "exposure" | "namespace" | "defaultActive" | "prepareLoadout"
  > {
  icon: IconName;
}

/** What the command slots take: the command api, and the pi surface until a plugin moves. */
export type CommandSlot = CommandApi | Command<any, any, any>;

/**
 * The execution shape every pi tool command shares: how it runs beside the
 * other calls, the parameters it takes, and the delegation from pi's `execute`
 * seam to the command's own run function.
 */
export function toolExecution<TParams extends TSchema, TDetails>(
  executionMode: "sequential" | "parallel",
  parameters: TParams,
  run: (params: Static<TParams>) => Promise<AgentToolResult<TDetails>>,
): Pick<
  Command<TParams, TDetails>,
  "executionMode" | "parameters" | "execute"
> {
  return {
    executionMode,
    parameters,
    async execute(_toolCallId, params) {
      return run(params);
    },
  };
}

export interface ToolRowSurface {
  key: string;

  owns(toolName: string): boolean;

  claim?: "tool" | "shape";

  body?(item: ToolTranscriptItem): JSX.Element | null;

  frame?: "band" | "page";

  tone?(item: ToolTranscriptItem): ToolBandTone | undefined;

  row?(item: ToolTranscriptItem): JSX.Element;

  preview?(item: ToolTranscriptItem): string | null | typeof NO_PREVIEW;

  chips?(item: ToolTranscriptItem): readonly ToolRowCell[];
}

export interface LogBlockSurface {
  draw(item: ToolTranscriptItem): JSX.Element | null;

  tone?: ToolBandTone;

  replacesAnswer?: boolean;
}

export interface PrintedAnswerSurface {
  key: string;

  draw(
    item: ToolTranscriptItem,
    printed: string,
    printedLines: number,
  ): JSX.Element | null;
}

export interface PanelServices {
  pickText(text: string): void;

  sendInstruction(text: string): void;

  /** Runs a command line in the session, and puts its answer in the log. */
  runCommand(command: string): void;

  clearQuery(): void;

  descend(target: ComposerTarget): void;

  /**
   * Stands a draft composer of the target's own: the band steps aside, the
   * composer stands alone with one empty line, and the panel answers it.
   */
  compose(target: ComposerTarget): void;
}

export interface PanelContext {
  cwd: string;
  toast: ToastFn;

  query: string;

  open: boolean;

  workedOn: boolean;

  /**
   * The folder's own files, read off the window's thread before any panel hook
   * stands. A panel that lists them reads the listing it is handed, and never
   * walks the disk itself: the walk is a read, and the window does not wait on
   * a read.
   */
  files: FileListState;

  /** The composer stands as this panel's draft: `query` holds the new line. */
  composing: boolean;

  windowWidth: number | undefined;
  windowHeight: number | undefined;

  actions: PanelServices;
}

export interface PanelPickActions<PaneServices = unknown> {
  toast(message: string): void;

  intent: PickIntent;

  close(): void;

  paneServices: PaneServices | null;
}

export interface ComposeActions<PaneServices = unknown> {
  toast(message: string): void;

  paneServices: PaneServices | null;
}

// What the panel answers the draft line with. A refused line leaves the draft
// composer standing with its words, so the person can mend them.
export interface ComposeFigure {
  wrote: boolean;

  notice: string;
}

// What a panel answers when the composer stands as its draft composer: the
// words of the line, and the notice the host prints for the write.
export interface ComposeSurface<State = any, PaneServices = unknown> {
  placeholder: string;

  status?: string;

  keys?: readonly Shortcut[];

  submit(
    text: string,
    state: State,
    actions: ComposeActions<PaneServices>,
  ): ComposeFigure | Promise<ComposeFigure>;
}

export interface PanelSurface<State = any, PaneServices = unknown> {
  target: ComposerTarget;

  keybinding?: string;

  open: ComposerEvent;

  wide?: boolean;

  use?(ctx: PanelContext): State;

  panel?(
    state: State,
    data: ComposerPanelData,
    paneServices: PaneServices,
  ): PanelView;

  pick?(
    row: ComposerPanelRow,
    state: State,
    actions: PanelPickActions<PaneServices>,
  ): void;

  from?: ComposerTarget;

  paneServices?(state: State): PaneServices;

  descend?: string;

  /** The panel can stand the composer as a draft of its own. */
  compose?: ComposeSurface<State, PaneServices>;

  choose?: string;

  deletes?: string;

  deleteRow?(
    row: ComposerPanelRow,
    state: State,
    actions: PanelPickActions<PaneServices>,
  ): void;

  opens?: string;

  edits?: string;
}

export interface PanelView {
  rows?: readonly ComposerPanelRow[];
  node?: ReactNode;

  onKey?(event: EventPayload): boolean;

  keys?: readonly Shortcut[];

  status?: ComposerPanelStatusSpec;

  rowsForFit?: number;

  tall?: boolean;

  busy?: boolean;

  busyText?: string;

  error?: string;

  emptyText?: string;

  total?: number;

  placeholder?: string;

  preview?: ComposerPreviewSpec;

  cursor?: BandCursor;

  previewNode?: ReactNode;

  listWidth?: number;
}

export interface CommandSurface {
  name: string;

  description: string;

  icon?: IconName;

  target?: ComposerTarget;

  keybinding?: string;

  run?: string;

  /**
   * The words the agent is sent as its own turn. A prompt file's body rides
   * here, so picking the command runs the prompt instead of typing it out.
   */
  instruction?: string;

  /** What the command does itself, with no panel, view or shell command behind it. */
  act?(toast: ToastFn): void;
}

export interface MemoryPageSurface {
  name: string;

  description: string;

  body: string;

  related?: string[];
}

export interface BannerActions {
  sendInstruction(text: string): void;
}

export interface BannerContext<S = unknown> {
  cwd: string;

  active: boolean;

  settings: S;

  promptTemplates(): readonly PromptTemplate[];

  actions: BannerActions;
}

export interface BannerBlockSurface<S = any, State = any> {
  id: string;

  settings?: TSchema;

  use?(ctx: BannerContext<S>): State;

  content(state: State, ctx: BannerContext<S>): JSX.Element | null;
}

export type PluginCategory =
  | "core"
  | "agent"
  | "project"
  | "surface"
  | "safety"
  | "session";

export const PLUGIN_CATEGORY_LABEL: Record<PluginCategory, string> = {
  core: "the app",
  agent: "agent tools",
  project: "project reads",
  surface: "answer surfaces",
  safety: "safety",
  session: "session",
};

export const PLUGIN_CATEGORIES = Object.keys(PLUGIN_CATEGORY_LABEL) as [
  PluginCategory,
  ...PluginCategory[],
];

const MAX_SUMMARY_CHARS = 72;

const restatesItsName = (
  summary: string,
  name: string,
  title: string,
): boolean => {
  const opening = summary
    .split(/[::\u2014]/)[0]!
    .trim()
    .toLowerCase();
  return (
    opening === name.trim().toLowerCase() ||
    opening === title.trim().toLowerCase()
  );
};

export interface PluginIdentity {
  title: string;

  summary: string;

  icon: IconName;

  category: PluginCategory;
}

// What a plugin is, without the code that answers to it: enough for a panel to
// list a plugin, and to switch it off, before its module is fetched at all.
export interface PluginBrief {
  name: string;

  identity: PluginIdentity;
}

export interface PluginRegistration extends PluginBrief {
  setup(api: PluginApi): void;
}

export type PluginSetup = (api: PluginApi) => void;

// The rules an identity answers to, spelled once so a plugin written inside
// this tree and a plugin found in a folder are graded the same way. The answer
// is the first thing wrong, or "" when the identity can stand in the panel.
export function identityRefusal(
  name: string,
  identity: PluginIdentity,
): string {
  if (name.trim() === "")
    return "a plugin must name itself — the name is the owner in every refusal";
  const at = `plugin ${JSON.stringify(name)}`;
  if (typeof identity?.title !== "string" || identity.title.trim() === "")
    return `${at} declares no title — the panel has to say what it is listing`;
  if (typeof identity.summary !== "string" || identity.summary.trim() === "")
    return `${at} declares no summary — one line saying what the app gains from it`;
  if (identity.summary.includes("\n"))
    return `${at}'s summary is more than one line — the panel draws it beside one row`;
  if (identity.summary.length > MAX_SUMMARY_CHARS)
    return `${at}'s summary runs ${String(identity.summary.length)} characters — the row draws one clause of at most ${String(MAX_SUMMARY_CHARS)}, and the panel would cut the rest`;
  if (restatesItsName(identity.summary, name, identity.title))
    return `${at}'s summary opens by restating its own name — the row already prints the name beside it`;
  if (typeof identity.icon !== "string" || identity.icon.trim() === "")
    return `${at} declares no mark for itself`;
  if (!PLUGIN_CATEGORIES.includes(identity.category))
    return `${at} claims the category ${JSON.stringify(String(identity.category))} — it is one of ${PLUGIN_CATEGORIES.join(", ")}`;
  return "";
}

export function definePlugin(
  name: string,
  identity: PluginIdentity,
  setup: (api: PluginApi) => void,
): PluginRegistration {
  const refusal = identityRefusal(name, identity);
  if (refusal !== "") throw new Error(refusal);
  return { name, identity, setup };
}
