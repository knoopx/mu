import type { TodoFigure } from "../types";
import {
  addedTextOf,
  droppedTextOf,
  isTodoLine,
  todoTextOf,
  todosOf,
} from "./document";
import { readTodoFile, writeTodoFile } from "./file";

const figureOf = (
  state: TodoFigure["state"],
  path: string,
  text: string,
  written = "",
  line = -1,
  error = "",
): TodoFigure => ({
  state,
  path,
  exists: text.trim() !== "",
  total: todosOf(text).length,
  written,
  line,
  error,
});

export interface TodoRead {
  file: Awaited<ReturnType<typeof readTodoFile>>;
  figure: TodoFigure;
}

export async function listTodos(
  cwd: string,
  named = "",
  signal?: AbortSignal,
): Promise<TodoRead> {
  const file = await readTodoFile(cwd, named, signal);

  return {
    file,
    figure:
      file.error === ""
        ? figureOf("listed", file.path, file.text)
        : figureOf("refused", file.path, "", "", -1, file.error),
  };
}

export async function addTodo(
  cwd: string,
  input: string,
  named = "",
): Promise<TodoFigure> {
  const file = await readTodoFile(cwd, named);
  if (file.error !== "")
    return figureOf("refused", file.path, "", "", -1, file.error);

  const typed = todoTextOf(input);
  if (typed.error !== "")
    return figureOf("refused", file.path, file.text, "", -1, typed.error);

  const next = addedTextOf(file.text, typed.text);
  const written = await writeTodoFile(file.path, next);
  if (written.error !== "")
    return figureOf(
      "refused",
      file.path,
      file.text,
      typed.text,
      -1,
      written.error,
    );

  const at = todosOf(next).find((todo) => todo.text === typed.text);

  return figureOf("added", file.path, next, typed.text, at?.line ?? -1);
}

export async function removeTodo(
  cwd: string,
  line: number,
  named = "",
): Promise<TodoFigure> {
  const file = await readTodoFile(cwd, named);
  if (file.error !== "")
    return figureOf("refused", file.path, "", "", -1, file.error);

  const lines = file.text.split("\n");

  if (!Number.isInteger(line) || line < 0 || line >= lines.length)
    return figureOf(
      "refused",
      file.path,
      file.text,
      "",
      line,
      `line ${String(line + 1)} is not a line of ${file.path}, which holds ${String(lines.length)} lines`,
    );

  if (!isTodoLine(lines[line] ?? ""))
    return figureOf(
      "refused",
      file.path,
      file.text,
      "",
      line,
      `line ${String(line + 1)} of ${file.path} is not a todo — it opens with neither a dash nor an annotation like TODO:`,
    );

  const next = droppedTextOf(file.text, line);
  const outcome = await writeTodoFile(file.path, next);
  if (outcome.error !== "")
    return figureOf("refused", file.path, file.text, "", line, outcome.error);

  return figureOf("dropped", file.path, next, (lines[line] ?? "").trim(), line);
}
