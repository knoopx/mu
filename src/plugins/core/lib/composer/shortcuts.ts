import type { EventPayload } from "@gpuix/native";
import { hints, navShortcuts, type Shortcut } from "adwaita-gpuix/shortcuts";
import { getKeybindings } from "../../../../keybindings/manager";
import { keyEventOf } from "../../../../keys";
import type { ComposerTarget } from "./mode";
import { host } from "../../../registry";
import {
  panelChooseWord,
  panelDeleteWord,
  panelEditWord,
  panelOpenWord,
  panelReturnTarget,
} from "../plugin/surfaces";

export type { Shortcut } from "adwaita-gpuix/shortcuts";

const DELETE_ROW_KEY = "composer.deleteRow";

const OPEN_ROW_KEY = "composer.openRow";

const EDIT_ROW_KEY = "composer.editRow";

const AUTOCOMPLETE_KEY = "editor.autocomplete";

const COMMANDS_CHOICE = "run";

const chooseWord = (panel: ComposerTarget | "commands"): string | undefined =>
  panel === "commands" ? COMMANDS_CHOICE : panelChooseWord(host(), panel);

export const panelCanDelete = (panel: ComposerTarget | "commands"): boolean =>
  panelDeleteWord(host(), panel) !== undefined;

export const panelCanOpen = (panel: ComposerTarget | "commands"): boolean =>
  panelOpenWord(host(), panel) !== undefined;

export const panelCanEdit = (panel: ComposerTarget | "commands"): boolean =>
  panelEditWord(host(), panel) !== undefined;

function panelShortcuts(
  panel: ComposerTarget | "commands",
  own?: readonly Shortcut[],
): Shortcut[] {
  const rows: Shortcut[] = [];
  rows.push(...navShortcuts({ select: "move" }));

  const choose = chooseWord(panel);
  if (choose !== undefined)
    rows.push({ id: "choose", kbds: ["enter"], desc: choose });
  if (panelCanOpen(panel))
    rows.push({
      id: "open",
      kbds: [getKeybindings().chord(OPEN_ROW_KEY)],
      desc: panelOpenWord(host(), panel) ?? "open",
    });
  if (panelCanEdit(panel))
    rows.push({
      id: "edit",
      kbds: [getKeybindings().chord(EDIT_ROW_KEY)],
      desc: panelEditWord(host(), panel) ?? "edit",
    });
  if (panelCanDelete(panel))
    rows.push({
      id: "delete",
      kbds: [getKeybindings().chord(DELETE_ROW_KEY)],
      desc: panelDeleteWord(host(), panel) ?? "delete",
    });
  rows.push(...(own ?? []));

  const back = panel === "commands" ? null : panelReturnTarget(host(), panel);
  rows.push(
    back === null
      ? { id: "close", kbds: ["escape"], desc: "close" }
      : { id: "back", kbds: ["escape"], desc: "back" },
  );
  return rows;
}

export function panelHints(
  panel: ComposerTarget | "commands",
  own?: readonly Shortcut[],
): Shortcut[] {
  return hints(panelShortcuts(panel, own));
}

function pathCompletionShortcuts(): Shortcut[] {
  return [
    {
      id: "complete",
      kbds: [getKeybindings().chord(AUTOCOMPLETE_KEY)],
      desc: "complete",
    },
    ...navShortcuts({ select: "move" }),

    { id: "choose", kbds: ["enter"], desc: "use" },
    { id: "close", kbds: ["escape"], desc: "close" },
  ];
}

export function pathCompletionHints(): Shortcut[] {
  return hints(pathCompletionShortcuts());
}

function isRowKey(event: EventPayload, id: string): boolean {
  if (event.isHeld === true) return false;
  return getKeybindings().matches(keyEventOf(event), id);
}

export const isDeleteRowKey = (event: EventPayload): boolean =>
  isRowKey(event, DELETE_ROW_KEY);

export const isOpenRowKey = (event: EventPayload): boolean =>
  isRowKey(event, OPEN_ROW_KEY);

export const isEditRowKey = (event: EventPayload): boolean =>
  isRowKey(event, EDIT_ROW_KEY);

const USER_MESSAGE_HISTORY_KEY = "composer.userMessageHistory";

function userMessageHistoryShortcuts(): Shortcut[] {
  return [
    ...navShortcuts({ select: "move" }),
    {
      id: "older",
      kbds: [getKeybindings().chord(USER_MESSAGE_HISTORY_KEY)],
      desc: "older",
    },
    { id: "use", kbds: ["enter"], desc: "use" },
    { id: "close", kbds: ["escape"], desc: "close" },
  ];
}

export function userMessageHistoryHints(): Shortcut[] {
  return hints(userMessageHistoryShortcuts());
}
