import type {
  ExtensionFactory,
  ToolDefinition,
  ToolExposure,
} from "@earendil-works/pi-coding-agent";
import type { JSX } from "react";
import type { IconName } from "adwaita-gpuix";
import { hasChord } from "../../../../keybindings/manager";
import { BUILT_IN_TOOL_ICONS, DEFAULT_TOOL_ICON } from "../agent/builtInTools";
import { answerPlateOf } from "../agent/toolPlate";
import type { ToolTranscriptItem } from "../agent/transcriptState";
import type { ToolRowCell } from "../ui/toolRowPaint";
import type { ToolBandTone } from "../ui/transcriptLayout";
import {
  panelDescendedFrom,
  type ComposerEvent,
  type ComposerTarget,
} from "../composer/mode";
import type { ComposerPanelData } from "../composer/panelData";
import {
  NO_PREVIEW,
  type BannerBlockSurface,
  type CommandApi,
  type CommandSlot,
  type ComposeSurface,
  type PrintedAnswerSurface,
  type CommandSurface,
  type PanelSurface,
  type PanelView,
  type ToolRowSurface,
} from "./manifest";
import { NuError, type NuCall, type NuParam } from "../../nu/commands/api";
import type { NuValue } from "../../nu/lib/values";
import { plainOf } from "../../nu/lib/values";
import { tableOf } from "../agent/toolText";
import type { PluginHost } from "./host";

/** A command, as pi registers it: `how` is how the model may reach it. */
const isCommandApi = (command: CommandSlot): command is CommandApi =>
  typeof (command as CommandApi).run === "function";

/** One declared parameter as the schema pi validates a call against. */
const jsonTypeOf = (type: string): string => {
  switch (type) {
    case "bool":
      return "boolean";
    case "int":
      return "integer";
    case "float":
      return "number";
    case "record":
      return "object";
    case "list":
      return "array";
    case "closure":
      return "string";
    default:
      return "string";
  }
};

const schemaOf = (params: readonly NuParam[]): {
  type: "object";
  properties: Record<string, unknown>;
  required: string[];
} => ({
  type: "object",
  properties: Object.fromEntries(
    params.map((param) => [
      param.name,
      { type: jsonTypeOf(param.type), description: param.description },
    ]),
  ),
  required: params.filter((param) => param.required).map((param) => param.name),
});

/**
 * The call a pi params bag stands for: every word in the flags, and the
 * non-switch words also in the order the command stated them, so a run reads
 * `flag(name)` or `at(index)` and never learns which spelling arrived. A bag
 * from the bridge carries exactly the words the command was given, and a bag
 * from the app carries the words the app passed.
 */
const callOf = (command: CommandApi, args: Record<string, unknown>): NuCall => {
  const declared = command.params ?? [];
  const wanted = [
    ...new Set([
      ...declared.filter((param) => param.required).map((param) => param.name),
      ...declared.map((param) => param.name),
    ]),
  ];
  const flags = new Map<string, NuValue | boolean>();
  const positional: NuValue[] = [];
  for (const name of wanted) {
    const value = args[name];
    if (value === undefined) continue;
    flags.set(name, value as NuValue | boolean);
    if (value !== true && value !== false) positional.push(value as NuValue);
  }
  for (const [name, value] of Object.entries(args))
    if (value !== undefined && !flags.has(name))
      flags.set(name, value as NuValue | boolean);
  return {
    input: null,
    positional,
    flags,
    closure: () => {
      throw new NuError(`${command.name} takes no closure`);
    },
    at: (index: number, wantedWord: string) => {
      const value = positional[index];
      if (value === undefined)
        throw new NuError(
          `${command.name} wanted ${wantedWord}`,
          declared.length === 0
            ? `${command.name} takes no words at all`
            : `the words it takes, in order: ${wanted.join(", ")}`,
        );
      return value;
    },
    flag: (name: string) => flags.get(name),
    readFrom: () => {},
    commands: () => ({
      add: () => {},
      find: () => undefined,
      names: () => [],
    }),
  };
};

const cellOf = (cell: unknown): string | number | boolean =>
  typeof cell === "object"
    ? JSON.stringify(cell)
    : (cell as string | number | boolean);

/**
 * The value as words for the surface that reads text: a string stands for
 * itself, rows of records draw as a table, and anything else answers as JSON.
 */
const renderOf = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (value === null) return "";
  if (Array.isArray(value))
    return tableOf(
      value.map((row) =>
        Object.fromEntries(
          Object.entries(row as Record<string, unknown>).map(([key, cell]) => [
            key,
            cellOf(cell),
          ]),
        ),
      ),
    );
  if (typeof value === "object")
    return tableOf([
      Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, cell]) => [
          key,
          cellOf(cell),
        ]),
      ),
    ]);
  return JSON.stringify(value);
};

/**
 * The pi surface a command is handed over as: a command in the command api is
 * synthesized into one — a parameters schema and an `execute` derived from it —
 * and one still on the pi surface is itself, unchanged.
 */
export function surfaceOf(command: CommandSlot) {
  return isCommandApi(command)
    ? {
        name: command.name,
        icon: command.icon,
        label: command.label,
        description: command.description,
        promptSnippet: command.promptSnippet,
        promptGuidelines: command.promptGuidelines,
        executionMode: command.executionMode,
        // The declared parameters ride along, so the bridge hands a snippet the
        // command's own words for them instead of re-reading a schema.
        params: command.params,
        parameters: schemaOf(command.params ?? []),
        async execute(_toolCallId: string, args: Record<string, unknown>) {
          // The run answers in the command api's own values; the surface that
          // needs words and the bands that read details get the plain form.
          const value = plainOf(await command.run(callOf(command, args)));
          return {
            content: [{ type: "text", text: renderOf(value) }],
            details: value,
          };
        },
      }
    : { ...command };
}

const handedOver = (command: CommandSlot, how: ToolExposure) => ({
  ...surfaceOf(command),
  exposure: how,
});

// What pi is handed, and what it is told about.
//
// One name is declared to the model: the command the agent slot holds, which
// is `nu`, the interpreter. The app's other commands are handed over as
// callables and declared by nothing, because a command a snippet asks for
// still has to run somewhere, and a run the app can guard, hook and draw is
// the app's own. Naming them to the model is not part of that:
// `sessionToolSelection` declares the agent slot alone, and pi keeps the rest
// from the model the same way, by a tool's `exposure`. A `Command` carries no
// exposure on purpose — a command is run, not reached — so this seam is where
// the app says how each slot stands: the agent slot `direct`, the one name
// the model is handed, and the command slot `deferred`, registered so a
// snippet can call it through the session, with the session's own hooks and
// guardrails, without the model ever being told its name.
export function agentTools(host: PluginHost): ToolDefinition[] {
  return [
    ...host.slots.agent.map((command) => handedOver(command, "direct")),
    ...host.slots.commands.map((command) => handedOver(command, "deferred")),
  ] as ToolDefinition[];
}

/** The names this app declares: `nu`, and nothing else. */
export function declaredToolNames(host: PluginHost): string[] {
  return host.slots.agent.map((command) => command.name);
}

/** Every name the app can run, declared or not. */
export function agentToolNames(host: PluginHost): string[] {
  return [...host.slots.agent, ...host.slots.commands].map(
    (command) => command.name,
  );
}

export function agentExtensions(host: PluginHost): ExtensionFactory[] {
  return host.slots.extensions;
}

function rowSurfaces(host: PluginHost): ToolRowSurface[] {
  return host.slots.rows;
}

const claimCache = new WeakMap<ToolTranscriptItem, ToolRowSurface[]>();

function claimedBy(
  host: PluginHost,
  item: ToolTranscriptItem,
): ToolRowSurface[] {
  const kept = claimCache.get(item);
  if (kept !== undefined) return kept;
  const claims = rowSurfaces(host).filter((surface) => surface.owns(item.name));
  const named = claims.filter((surface) => surface.claim !== "shape");
  const claimed = named.length > 0 ? named : claims;
  claimCache.set(item, claimed);
  return claimed;
}

export function toolIconFor(host: PluginHost, name: string): IconName {
  const key = name.toLowerCase();
  return (
    host.slots.toolIcons.get(key) ??
    BUILT_IN_TOOL_ICONS[key] ??
    DEFAULT_TOOL_ICON
  );
}

export function dedicatedRowOf(
  host: PluginHost,
  item: ToolTranscriptItem,
): JSX.Element | null {
  for (const surface of claimedBy(host, item))
    if (surface.row !== undefined) return surface.row(item);
  return null;
}

export function answerBodiesOf(
  host: PluginHost,
  item: ToolTranscriptItem,
): {
  key: string;
  frame: "band" | "page";
  tone: ToolBandTone;
  body: JSX.Element;
}[] {
  const panels: {
    key: string;
    frame: "band" | "page";
    tone: ToolBandTone;
    body: JSX.Element;
  }[] = [];
  for (const surface of claimedBy(host, item)) {
    if (surface.body === undefined) continue;

    const body = surface.body(item);
    if (body !== null && body !== undefined)
      panels.push({
        key: surface.key,
        frame: surface.frame ?? "band",
        tone: surface.tone?.(item) ?? answerPlateOf(item),
        body,
      });
  }
  return panels;
}

export function blockBodiesOf(
  host: PluginHost,
  item: ToolTranscriptItem,
): {
  key: string;
  tone: ToolBandTone;
  body: JSX.Element;
  replacesAnswer: boolean;
}[] {
  const bodies: {
    key: string;
    tone: ToolBandTone;
    body: JSX.Element;
    replacesAnswer: boolean;
  }[] = [];
  for (const block of host.slots.blocks) {
    const body = block.draw(item);
    if (body !== null && body !== undefined)
      bodies.push({
        key: `${block.plugin}-block`,
        tone: block.tone,
        replacesAnswer: block.replacesAnswer,
        body,
      });
  }
  return bodies;
}

export function printedAnswerOf(
  answers: readonly PrintedAnswerSurface[],
  item: ToolTranscriptItem,
  printed: string,
  printedLines: number,
): JSX.Element | null {
  for (const surface of answers) {
    const body = surface.draw(item, printed, printedLines);
    if (body !== null && body !== undefined) return body;
  }
  return null;
}

export function headerChipsOf(
  host: PluginHost,
  item: ToolTranscriptItem,
): readonly ToolRowCell[] {
  for (const surface of claimedBy(host, item))
    if (surface.chips !== undefined) return surface.chips(item);
  return [];
}

export function toolPreviewOf(
  host: PluginHost,
  item: ToolTranscriptItem,
): string | null | typeof NO_PREVIEW {
  for (const surface of claimedBy(host, item)) {
    if (surface.preview === undefined) continue;
    const line = surface.preview(item);
    if (line === NO_PREVIEW) return NO_PREVIEW;
    if (line !== null && line !== "") return line;
  }
  return null;
}

export function ownsItsRows(
  host: PluginHost,
  item: ToolTranscriptItem,
): boolean {
  if (claimedBy(host, item).some((surface) => surface.body !== undefined))
    return true;
  return blockBodiesOf(host, item).length > 0;
}

export function panelSurfaces(host: PluginHost): PanelSurface[] {
  return host.slots.panels;
}

function panelForTarget(
  host: PluginHost,
  target: ComposerTarget,
): PanelSurface | null {
  return host.slots.panels.find((panel) => panel.target === target) ?? null;
}

export function paneServicesOf(
  host: PluginHost,
  from: ComposerTarget | null,
  state: ReadonlyMap<ComposerTarget, unknown>,
): unknown {
  if (from === null) return null;
  const surface = panelForTarget(host, from);
  if (surface?.paneServices === undefined) return null;
  return surface.paneServices(state.get(from));
}

export function panelViewOf(
  host: PluginHost,
  target: ComposerTarget,
  state: unknown,
  data: ComposerPanelData,
): PanelView | null {
  const surface = panelForTarget(host, target);
  if (surface?.panel === undefined) return null;

  return surface.panel(
    state,
    data,
    paneServicesOf(
      host,
      panelDescendedFrom(data.mode)?.target ?? null,
      data.panelState,
    ),
  );
}

export function composeSurfaceOf(
  host: PluginHost,
  target: ComposerTarget,
): ComposeSurface | null {
  return panelForTarget(host, target)?.compose ?? null;
}

export function panelReturnTarget(
  host: PluginHost,
  target: ComposerTarget,
): ComposerTarget | null {
  return panelForTarget(host, target)?.from ?? null;
}

export function panelOwnsPane(
  host: PluginHost,
  target: ComposerTarget,
  from: ComposerTarget | null,
): boolean {
  if (from === null) return false;
  return panelForTarget(host, target)?.from === from;
}

export function panelPickFor(
  host: PluginHost,
  target: ComposerTarget,
): PanelSurface["pick"] {
  return panelForTarget(host, target)?.pick;
}

export function panelDeleteFor(
  host: PluginHost,
  target: ComposerTarget,
): PanelSurface["deleteRow"] {
  return panelForTarget(host, target)?.deleteRow;
}

function panelWord(
  host: PluginHost,
  target: ComposerTarget | "commands",
  word: "choose" | "deletes" | "opens" | "edits" | "descend",
): string | undefined {
  return host.slots.panels.find((panel) => panel.target === target)?.[word];
}

export const panelChooseWord = (
  host: PluginHost,
  target: ComposerTarget | "commands",
): string | undefined => panelWord(host, target, "choose");

export const panelDeleteWord = (
  host: PluginHost,
  target: ComposerTarget | "commands",
): string | undefined => panelWord(host, target, "deletes");

export const panelOpenWord = (
  host: PluginHost,
  target: ComposerTarget | "commands",
): string | undefined => panelWord(host, target, "opens");

export const panelEditWord = (
  host: PluginHost,
  target: ComposerTarget | "commands",
): string | undefined => panelWord(host, target, "edits");

export const panelDescendWord = (
  host: PluginHost,
  target: ComposerTarget | "commands",
): string | undefined => panelWord(host, target, "descend");

export const panelDescends = (
  host: PluginHost,
  target: ComposerTarget,
): boolean => panelDescendWord(host, target) !== undefined;

export function panelHotkeys(
  host: PluginHost,
): { id: string; event: ComposerEvent }[] {
  return host.slots.panels
    .filter((panel) => panel.keybinding !== undefined)
    .map((panel) => ({ id: panel.keybinding ?? "", event: panel.open }));
}

export function panelChordOf(
  host: PluginHost,
  target: ComposerTarget,
): string | null {
  return panelForTarget(host, target)?.keybinding ?? null;
}

export function bannerBlocks(host: PluginHost): BannerBlockSurface[] {
  return host.slots.banners;
}

export function commandSurfaces(host: PluginHost): CommandSurface[] {
  return host.slots.composerCommands;
}

export function commandByName(
  host: PluginHost,
  name: string,
): CommandSurface | null {
  return host.slots.composerCommands.find((command) => command.name === name) ?? null;
}

export function commandChordOf(
  host: PluginHost,
  command: CommandSurface,
): string | null {
  const own = command.keybinding?.trim() ?? "";
  if (own !== "") return hasChord(own) ? own : null;
  const bound =
    command.target !== undefined
      ? panelForTarget(host, command.target)?.keybinding
      : undefined;
  const keybinding = bound?.trim() ?? "";
  return keybinding !== "" && hasChord(keybinding) ? keybinding : null;
}
