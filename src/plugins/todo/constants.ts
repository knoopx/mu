import type { IconName } from "adwaita-gpuix";

import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const TODO_PLUGIN = "todo";

export const TODO_LABEL = "Todos";

export const TODO_ICON: IconName = "task";

export const TODO_TARGET = "todo";

export const TODO_PANEL_KEY = "composer.todos";

// The file the list lives in, and the name the tools take when none is given.
export const TODO_FILE = "TODO.md";

export const TODOS_TOOL = "todos";
export const TODO_ADD_TOOL = "todo-add";
export const TODO_DROP_TOOL = "todo-drop";

export const TODO_TOOLSET: ToolsetRef = {
  name: "todos",
  summary: "Read the run's to-do list, add a line to it, and drop one",
};

export const LIST_ICON: IconName = "list-alt";
export const ADD_ICON: IconName = "playlist-add";
export const DROP_ICON: IconName = "remove";

// A todo line carries no box, so the row states the box the line does not have.
export const OPEN_MARK: IconName = "radio-button-unchecked";
export const DONE_MARK: IconName = "check-circle";

export const MAX_FILE_BYTES = 200_000;
export const MAX_PATH_CHARS = 240;
export const MAX_TODO_CHARS = 240;

export const PANEL_ROWS_CAP = 200;

export const ANSWER_TODOS = 40;
export const ANSWER_LINE_CHARS = 120;

// The draft composer's own words: the line stands empty, and says what it holds.
export const DRAFT_PLACEHOLDER = "the new todo";

export const FILTER_PLACEHOLDER = "filter todos";
