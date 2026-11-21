import { ANSWER_LINE_CHARS, ANSWER_TODOS } from "../constants";
import type { TodoEntry, TodoFigure } from "../types";

const cut = (text: string): string =>
  text.length <= ANSWER_LINE_CHARS
    ? text
    : `${text.slice(0, ANSWER_LINE_CHARS - 1)}…`;

const listedOf = (todos: readonly TodoEntry[]): string => {
  if (todos.length === 0) return "";

  const shown = todos.slice(0, ANSWER_TODOS);
  const lines = shown.map(
    (todo) =>
      `${String(todo.line + 1)}. ${todo.mark === "" ? "" : `${todo.mark}: `}${cut(todo.text)}${todo.done ? " [done]" : ""}`,
  );
  const rest = todos.length - shown.length;

  return `${lines.join("\n")}${rest > 0 ? `\n… and ${String(rest)} more` : ""}`;
};

export function todoAnswerOf(
  figure: TodoFigure,
  todos: readonly TodoEntry[] = [],
): string {
  if (figure.state === "refused")
    return figure.error === ""
      ? "the to-do list could not be read"
      : `Not done: ${figure.error}`;

  if (figure.state === "added")
    return [
      `The line went into ${figure.path} at line ${String(figure.line + 1)}.`,
      `- ${figure.written}`,
      `${String(figure.total)} todos in the file.`,
    ].join("\n");

  if (figure.state === "dropped")
    return [
      `The line went out of ${figure.path} at line ${String(figure.line + 1)}.`,
      figure.written,
      `${String(figure.total)} todos left in the file.`,
    ].join("\n");

  if (!figure.exists)
    return [
      `${figure.path} is not in this folder yet.`,
      "`todo-add` writes the first line there.",
    ].join("\n");

  return [
    `${figure.path} holds ${String(figure.total)} todos.`,
    listedOf(todos),
  ]
    .filter((line) => line !== "")
    .join("\n");
}
