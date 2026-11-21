import { isAbsolute, join } from "node:path";

import {
  readTextFile,
  sizeRefusalOf,
  writeTextFile,
} from "../../core/lib/files/textFile";
import { MAX_FILE_BYTES, MAX_PATH_CHARS, TODO_FILE } from "../constants";
import type { TodoFile } from "../types";
import { todosOf } from "./document";

// The list lives in the folder the run stands in. A call may name another file,
// and a name without a folder is read beside TODO.md.
export const todoPathOf = (cwd: string, named = ""): string => {
  const asked = named.trim();
  if (asked === "") return join(cwd, TODO_FILE);
  return isAbsolute(asked) ? asked : join(cwd, asked);
};

export const EMPTY_FILE: TodoFile = {
  path: "",
  exists: false,
  text: "",
  todos: [],
  bytes: 0,
  error: "",
};

const missing = (path: string): TodoFile => ({
  ...EMPTY_FILE,
  path,
  exists: false,
});

const failed = (path: string, error: string): TodoFile => ({
  ...missing(path),
  error,
});

export async function readTodoFile(
  cwd: string,
  named = "",
  signal?: AbortSignal,
): Promise<TodoFile> {
  const path = todoPathOf(cwd, named);

  const read = await readTextFile(
    path,
    MAX_PATH_CHARS,
    {
      noun: "to-do list",
      maxBytes: MAX_FILE_BYTES,
      tooBig: (bytes) =>
        sizeRefusalOf(
          bytes,
          MAX_FILE_BYTES,
          "a to-do list",
          "the list is a line per todo — name the file that holds the ones you are working",
        ),
    },
    signal,
  );

  // No file yet is not a refusal: the panel says so, and ctrl+n writes the first.
  if (read.error !== "")
    return read.error.startsWith("that file is not there")
      ? missing(path)
      : failed(path, read.error);

  if (read.text.includes("\0"))
    return failed(
      path,
      "that file is binary — a to-do list is text: one line per todo, opening with a dash or an annotation like TODO:",
    );

  return {
    path,
    exists: true,
    text: read.text,
    todos: todosOf(read.text),
    bytes: read.bytes,
    error: "",
  };
}

export interface WrittenFile {
  path: string;
  bytes: number;
  error: string;
}

export async function writeTodoFile(
  path: string,
  text: string,
): Promise<WrittenFile> {
  const failedWith = await writeTextFile(path, text);
  if (failedWith !== "")
    return {
      path,
      bytes: 0,
      error: `that file could not be written: ${failedWith}`,
    };
  return { path, bytes: text.length, error: "" };
}
