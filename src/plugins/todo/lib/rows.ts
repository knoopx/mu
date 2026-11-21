import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import { DONE_MARK, OPEN_MARK } from "../constants";
import type { TodoEntry } from "../types";

export const lineOf = (key: string): number => {
  const named = Number.parseInt(key, 10);
  return Number.isFinite(named) ? named : -1;
};

// One row per dash-line, keyed by the line the file holds it at. The list is the
// whole panel: the file is the document, and it is not echoed beside the rows.
// A new todo is not a row — `ctrl+n` stands a composer of its own, and the words
// are on show there before they are written.
export function todoRowsOf(todos: readonly TodoEntry[]): ComposerPanelRow[] {
  return todos.map((todo) => ({
    kind: "option" as const,
    key: String(todo.line),
    label: todo.text,

    icon: todo.done ? DONE_MARK : OPEN_MARK,
    // An annotation names its kind, and the row says which: a fix reads as a fix.
    ...(todo.mark === "" ? {} : { caption: todo.mark.toLowerCase() }),
  }));
}
