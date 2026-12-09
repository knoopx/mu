export interface KeybindingDefinition {
  id: string;
  key: string;
  description: string;
}
export type KeybindingDefinitions = Record<string, KeybindingDefinition[]>;
export interface KeybindingConflict {
  id: string;
  key: string;
  with: string;
}

function def(
  id: string,
  key: string,
  description: string,
): KeybindingDefinition {
  return { id, key, description };
}

export function altBoundChords(
  definitions: KeybindingDefinitions = APP_KEYBINDINGS,
): string[] {
  const bound: string[] = [];
  for (const entries of Object.values(definitions))
    for (const entry of entries)
      if (parseChordNamesAlt(entry.key))
        bound.push(`${entry.id} → ${entry.key}`);
  return bound;
}

function parseChordNamesAlt(chord: string): boolean {
  return chord
    .toLowerCase()
    .split("+")
    .slice(0, -1)
    .some((token) => token === "alt" || token === "meta" || token === "option");
}

export const APP_KEYBINDINGS: KeybindingDefinitions = {
  editor: [
    def(
      "editor.submit",
      "enter",
      "Submit the draft; on an empty draft, resume the stopped run",
    ),
    def("editor.newline", "shift+enter", "Insert a new line"),
    def("editor.autocomplete", "tab", "Trigger autocomplete"),
    def("editor.deleteToLineStart", "ctrl+u", "Delete to start of line"),
    def("editor.deleteWordBackward", "ctrl+w", "Delete word backward"),
    def("editor.deleteWordForward", "ctrl+delete", "Delete word forward"),
    def("editor.lineStart", "ctrl+a", "Move to line start"),
    def("editor.lineEnd", "ctrl+e", "Move to line end"),
    def("editor.jumpForward", "ctrl+]", "Jump forward to character"),
    def("editor.jumpBackward", "ctrl+shift+]", "Jump backward to character"),
  ],
  input: [
    def("input.submit", "enter", "Submit"),
    def("input.lineStart", "ctrl+a", "Move to line start"),
    def("input.lineEnd", "ctrl+e", "Move to line end"),
    def("input.deleteWordBackward", "ctrl+w", "Delete word backward"),
    def("input.deleteToLineStart", "ctrl+u", "Delete to start of line"),
  ],
  list: [
    def("list.select", "enter", "Select the highlighted item"),
    def("list.cancel", "escape", "Cancel"),
  ],
  composer: [
    def("composer.commands", "ctrl+shift+p", "Open the command composer"),
    def("composer.models", "ctrl+l", "Open the model composer"),
    def("composer.thinking", "ctrl+t", "Open the thinking composer"),
    def(
      "composer.sessions",
      "ctrl+h",
      "Open the project session history composer",
    ),
    def("composer.files", "ctrl+p", "Open the file composer"),
    def(
      "composer.userMessageHistory",
      "ctrl+r",
      "Reverse search the user message history of the run",
    ),
    def(
      "composer.paste",
      "ctrl+v",
      "Paste the clipboard into the composer: an image, or its text",
    ),
    def(
      "composer.clear",
      "ctrl+c",
      "Clear the composer draft (text and attachments)",
    ),
    def(
      "composer.followUp",
      "ctrl+enter",
      "Queue the draft as a follow-up, or resume the stopped run when the draft is empty",
    ),
    def("composer.changes", "ctrl+k", "Open the changes composer panel"),
    def(
      "composer.oplog",
      "ctrl+o",
      "Open the repo operation log composer panel",
    ),
    def(
      "composer.guardrails",
      "ctrl+shift+g",
      "Open the guardrails composer panel",
    ),
    def("composer.tree", "ctrl+shift+t", "Open the run history tree"),
    def(
      "composer.plugins",
      "ctrl+shift+a",
      "Open the plugins panel (what this build is made of)",
    ),
    def(
      "composer.projects",
      "ctrl+shift+j",
      "Open the projects composer panel and start a window in another folder",
    ),
    def(
      "composer.symbols",
      "ctrl+shift+s",
      "Search the project's definitions and jump to one",
    ),
    def(
      "composer.shell",
      "ctrl+shift+enter",
      "Open the shell composer panel and run command lines into the log",
    ),
    def(
      "composer.theme",
      "ctrl+,",
      "Open the theme composer with a live preview",
    ),
    def(
      "composer.accent",
      "ctrl+shift+,",
      "Open the accent composer with a live preview",
    ),
    def(
      "composer.todos",
      "ctrl+shift+o",
      "Open the run's to-do list, held in TODO.md",
    ),
    def(
      "composer.memories",
      "ctrl+shift+u",
      "Browse what this project and you have remembered, stand behind a record, or drop one",
    ),
  ],
  // Chords answered on a highlighted row of a standing composer panel: they
  // fire only while such a panel holds focus, so they share chords with the
  // global composer bindings without colliding with them.
  row: [
    def(
      "composer.deleteRow",
      "delete",
      "Delete the highlighted row in a composer panel that can delete one",
    ),
    def(
      "composer.openRow",
      "ctrl+o",
      "Open the highlighted file in the desktop's default app in the file composer panel",
    ),
    def(
      "composer.editRow",
      "ctrl+e",
      "Open the highlighted file in the editor in the file composer panel",
    ),
  ],
  transcript: [
    def(
      "transcript.prevPoint",
      "ctrl+pageup",
      "Scroll to the previous conversation point",
    ),
    def(
      "transcript.nextPoint",
      "ctrl+pagedown",
      "Scroll to the next conversation point",
    ),
    def("transcript.start", "ctrl+home", "Scroll to the start of the log"),
    def("transcript.end", "ctrl+end", "Scroll to the end of the log"),
  ],
  ui: [
    def(
      "ui.newWindow",
      "ctrl+shift+n",
      "Open a new window in the same workspace",
    ),
    def("ui.newSession", "ctrl+n", "Start a new agent session"),
    def("ui.debug", "ctrl+shift+x", "Global debug toggle"),
    def("ui.cycleSettings", "space", "Cycle value of the selected setting"),
  ],
};
