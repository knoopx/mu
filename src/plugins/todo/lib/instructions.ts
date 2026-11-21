import { relative } from "node:path";

import { TODO_DROP_TOOL, TODOS_COMMAND } from "../constants";
import type { TodoEntry } from "../types";

// The list lives beside the folder the run stands in, and the tools name it from
// that folder. A message to the session names it the same way, so the person can
// follow the line the message points at.
export const namedPathOf = (cwd: string, path: string): string => {
  const named = relative(cwd, path);
  return named === "" || named.startsWith("..") ? path : named;
};

// The line number a tool answer prints for the todo, which counts from one.
const answerLineOf = (todo: TodoEntry): string => String(todo.line + 1);

// Where the file defines the todo: its name, and the line that holds it.
export const sourceOf = (path: string, todo: TodoEntry): string =>
  `${path}:${answerLineOf(todo)}`;

// The line a todo row sends to the session. The row stands for a line of the
// file, so the message names that source — the file and the line that define the
// todo — and asks for the line back out of the file once the work is done.
export function workInstruction(path: string, todo: TodoEntry): string {
  const read = `\`${TODOS_COMMAND}(file="${path}")\``;
  const mark = todo.mark === "" ? "" : `${todo.mark}: `;

  return [
    `Work the todo defined at \`${sourceOf(path, todo)}\`.`,
    `The line reads \`${mark}${todo.text}\`.`,
    `Read the list first with ${read}, and work only what that todo asks.`,
    `When the work is done, take the todo out of ${path}. Read the list again with ${read}, then call \`${TODO_DROP_TOOL}(line, file="${path}")\` with \`line\` set to the number that read prints, because an edit above the todo moves its number.`,
    "Report what the work changed.",
  ].join("\n");
}

// What the panel says once the line has gone to the session.
export const workedNoticeOf = (path: string, todo: TodoEntry): string =>
  `todo sent to the agent · line ${answerLineOf(todo)} of ${path}`;
