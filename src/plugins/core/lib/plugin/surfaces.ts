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
  type Command,
  type BannerBlockSurface,
  type ComposeSurface,
  type PrintedAnswerSurface,
  type CommandSurface,
  type PanelSurface,
  type PanelView,
  type ToolRowSurface,
} from "./manifest";
import type { PluginHost } from "./host";

/** A command, as pi registers it: `how` is how the model may reach it. */
const handedOver = (command: Command, how: ToolExposure) => ({
  ...command,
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
