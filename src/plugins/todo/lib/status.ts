import { TODO_FILE } from "../constants";
import type { TodoFile, TodoFigure } from "../types";

export const todoStatusText = (
  file: TodoFile,
  shown: number,
  query: string,
): string => {
  if (file.error !== "") return file.error;
  if (!file.exists) return `${TODO_FILE} is not in this folder yet`;
  if (query.trim() === "")
    return `${String(file.todos.length)} todos in ${file.path}`;
  return `${String(shown)} of ${String(file.todos.length)} todos match “${query.trim()}”`;
};

export const todoEmptyText = (file: TodoFile, query: string): string => {
  if (file.error !== "") return "the list could not be read";
  if (!file.exists)
    return `${TODO_FILE} is not here yet — ctrl+n writes the first line`;
  if (query.trim() !== "") return "no todo matches the words you typed";
  return `no todo in ${TODO_FILE} yet — a line opening with a dash or TODO: is one`;
};

// What the draft composer says over the empty line: the words are the todo, and
// Enter puts them in the file the list reads.
export const draftStatusText = (): string =>
  `type the todo · Enter writes it into ${TODO_FILE}`;

export const addedNoticeOf = (figure: TodoFigure): string =>
  figure.error !== ""
    ? figure.error
    : `todo written · line ${String(figure.line + 1)} of ${figure.path}`;

export const droppedNoticeOf = (figure: TodoFigure): string =>
  figure.error !== ""
    ? figure.error
    : `todo dropped · ${figure.path} now holds ${String(figure.total)} todos`;
