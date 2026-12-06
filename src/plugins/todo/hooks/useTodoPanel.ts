import { useCallback, useEffect, useMemo, useState } from "react";
import type { EventPayload } from "@gpuix/native";
import type { Shortcut } from "adwaita-gpuix/shortcuts";

import { keyOf, modsOf } from "../../core/lib/ui/keyEvents";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import type {
  ComposeFigure,
  PanelContext,
} from "../../core/lib/plugin/manifest";
import { FILTER_PLACEHOLDER, PANEL_ROWS_CAP, TODO_TARGET } from "../constants";
import { todoTextOf } from "../lib/document";
import { addTodo, removeTodo } from "../lib/edit";
import { EMPTY_FILE, readTodoFile } from "../lib/file";
import {
  namedPathOf,
  workedNoticeOf,
  workInstruction,
} from "../lib/instructions";
import { lineOf, todoRowsOf } from "../lib/rows";
import { TODO_HINTS, isKeyHeld, matchTodoKey } from "../lib/shortcuts";
import {
  addedNoticeOf,
  droppedNoticeOf,
  todoEmptyText,
  todoStatusText,
} from "../lib/status";
import type { TodoFile } from "../types";

export interface TodoPanelApi {
  rows: ComposerPanelRow[];

  total: number;

  statusText: string;
  emptyText: string;
  error: string;

  band: number | undefined;

  keys: readonly Shortcut[];

  placeholder: string;

  // The composer stands as this panel's draft: its own empty line, answered here.
  composing: boolean;

  runKey(event: EventPayload): boolean;

  /** Sends one row's todo to the session, and says what the panel did. */
  work(key: string): string;

  drop(key: string): Promise<string>;

  /** Writes the words of the draft line into the file, and says what happened. */
  addTyped(text: string): Promise<ComposeFigure>;
}

export function useTodoPanel(ctx: PanelContext): TodoPanelApi {
  const { cwd, query, open, composing, actions, windowWidth } = ctx;

  const [file, setFile] = useState<TodoFile>(EMPTY_FILE);
  const [generation, repaint] = useState(0);

  useEffect(() => {
    if (!open) return;
    let live = true;
    void readTodoFile(cwd).then((next) => {
      if (live) setFile(next);
    });
    return () => {
      live = false;
    };
  }, [cwd, open, generation]);

  const shown = useMemo(() => {
    const all = file.todos.slice(0, PANEL_ROWS_CAP);
    const word = composing ? "" : query.trim().toLowerCase();
    return word === ""
      ? all
      : all.filter((todo) => todo.text.toLowerCase().includes(word));
  }, [composing, file, query]);

  const rows = useMemo<ComposerPanelRow[]>(() => todoRowsOf(shown), [shown]);

  // The band answers its own `ctrl+n`, and answers it by asking for a composer
  // of its own: the list steps aside, one empty line stands where the draft
  // stands, and the window's new session keeps its hands off.
  const runKey = useCallback(
    (event: EventPayload): boolean => {
      if (isKeyHeld(event)) return false;
      if (matchTodoKey(keyOf(event), modsOf(event)) !== "new-todo")
        return false;

      actions.compose(TODO_TARGET);
      return true;
    },
    [actions],
  );

  // The row names its todo to the session and the session starts on it at once,
  // the way the change stack sends a describe: the message points at the line of
  // the file that defines the todo, and asks for that line back out when the
  // work is done.
  const work = useCallback(
    (key: string): string => {
      const todo = file.todos.find((entry) => entry.line === lineOf(key));
      if (todo === undefined) return "";

      const path = namedPathOf(cwd, file.path);
      actions.sendInstruction(workInstruction(path, todo));
      return workedNoticeOf(path, todo);
    },
    [actions, cwd, file],
  );

  const drop = useCallback(
    async (key: string): Promise<string> => {
      const figure = await removeTodo(cwd, lineOf(key));
      repaint((n) => n + 1);
      return droppedNoticeOf(figure);
    },
    [cwd],
  );

  const addTyped = useCallback(
    async (text: string): Promise<ComposeFigure> => {
      const typed = todoTextOf(text);
      if (typed.error !== "") return { wrote: false, notice: typed.error };

      const figure = await addTodo(cwd, typed.text);
      repaint((n) => n + 1);
      return { wrote: figure.error === "", notice: addedNoticeOf(figure) };
    },
    [cwd],
  );

  // One object for one panel state, as usePanelStates holds its map by: it
  // keeps the map it had only while every panel hands over the object it
  // handed over last time. A fresh one here says this panel moved when it did
  // not, and the band under the log is rebuilt on every paint of the log.
  return useMemo(
    () => ({
      rows,
      band: windowWidth,
      total: file.todos.length,
      statusText: todoStatusText(file, shown.length, query),
      emptyText: todoEmptyText(file, query),
      error: file.error,
      keys: TODO_HINTS,
      placeholder: FILTER_PLACEHOLDER,
      composing,
      runKey,
      work,
      drop,
      addTyped,
    }),
    [
      rows,
      windowWidth,
      file,
      shown.length,
      query,
      composing,
      runKey,
      work,
      drop,
      addTyped,
    ],
  );
}
