import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  ADD_ICON,
  DROP_ICON,
  LIST_ICON,
  MAX_PATH_CHARS,
  MAX_TODO_CHARS,
  TODO_ADD_TOOL,
  TODO_DROP_TOOL,
  TODOS_TOOL,
  TODO_TOOLSET,
} from "../constants";
import { todoAnswerOf } from "../lib/answer";
import { addTodo, listTodos, removeTodo } from "../lib/edit";
import type { TodoFigure } from "../types";

const fileParam = Type.Optional(
  Type.String({
    minLength: 1,
    maxLength: MAX_PATH_CHARS,
    description:
      "The list's file. Left out, it is `TODO.md` in the folder the run stands in. A name without a folder is read beside it.",
  }),
);

const ListParameters = Type.Object({ file: fileParam });

const AddParameters = Type.Object({
  todo: Type.String({
    minLength: 1,
    maxLength: MAX_TODO_CHARS,
    description:
      "The todo's words: a plain sentence, or an annotation such as `FIX: the panel jumps`.",
  }),
  file: fileParam,
});

const DropParameters = Type.Object({
  line: Type.Number({
    description:
      "The line the file holds the todo at, as `todos` prints it — the first line of the file is 1.",
  }),
  file: fileParam,
});

export const todosTool: PluginTool<typeof ListParameters, TodoFigure> = {
  name: TODOS_TOOL,
  toolsets: [TODO_TOOLSET],
  icon: LIST_ICON,
  label: "Read the to-do list",
  description:
    "Reads the run's to-do list. The list is one text file: a line of it that starts " +
    "with a dash is a todo, and so is a line that opens with the annotation a code " +
    "comment carries — `TODO:`, `FIX:`, `FIXME:`, `HACK:`, `XXX:` — so the file reads as " +
    "markdown and can hold headings, paragraphs and rules between the todos. The answer " +
    "states how many todos the file " +
    "holds, then each todo with the line the file holds it at — that number is what " +
    "`todo-drop` names back. A file that is not there is stated as not being there, and " +
    "`todo-add` writes the first line there. Nothing is written.",
  promptSnippet: "Read the to-do list, with a line number for each todo",
  promptGuidelines: [
    "Name the line number the read printed when you drop a todo. An edit elsewhere in the file moves the numbers, so read again first.",
    "The file is the store: the person works the same lines in the todos panel, so there is no second list to keep in sync.",
  ],
  parameters: ListParameters,

  async execute(_toolCallId, params, signal) {
    const { file, figure } = await listTodos(
      process.cwd(),
      params.file ?? "",
      signal,
    );
    return toolResult(todoAnswerOf(figure, file.todos), figure);
  },
};

export const todoAddTool: PluginTool<typeof AddParameters, TodoFigure> = {
  name: TODO_ADD_TOOL,
  toolsets: [TODO_TOOLSET],
  icon: ADD_ICON,
  label: "Add a todo",
  description:
    "Writes one todo into the list. A plain sentence goes in as a line starting with a " +
    "dash; words you open with `TODO:` or `FIX:` keep that annotation, so the line still " +
    "reads as one. The line goes under " +
    "the last todo, so a file with sections keeps its sections and a plain file just " +
    "grows. The words are cut to one line: runs of spaces go, and a leading dash of your " +
    "own is not repeated. Empty words, a line of dashes, and a line past the length a todo " +
    "holds are refused with a sentence about the line. A list that is not there yet is " +
    "written, with the todo as its first line.",
  promptSnippet: "Write one todo line into the list",
  promptGuidelines: [
    "One todo per call, in the file's own words. A todo that names two things is two lines.",
    "A todo you were asked to drop and re-add is two calls, not a rewrite of the file.",
  ],
  parameters: AddParameters,

  async execute(_toolCallId, params) {
    const figure = await addTodo(process.cwd(), params.todo, params.file ?? "");
    return toolResult(todoAnswerOf(figure), figure);
  },
};

export const todoDropTool: PluginTool<typeof DropParameters, TodoFigure> = {
  name: TODO_DROP_TOOL,
  toolsets: [TODO_TOOLSET],
  icon: DROP_ICON,
  label: "Drop a todo",
  description:
    "Takes one todo line out of the list. Name the line number the read printed. A line " +
    "outside the file, and a line that is not a todo — neither a dash nor an annotation — " +
    "are refused with a " +
    "sentence about the line, so a heading or a paragraph cannot go out by accident. " +
    "Nothing else in the file moves, and the count left in the file is stated. A dropped " +
    "line is not kept anywhere, so drop a todo only when it is finished or no longer wanted.",
  promptSnippet: "Take one todo line out of the list by its line number",
  promptGuidelines: [
    "Read the list before dropping a line from it, and name the line the read printed.",
    "The person sends you a todo from the panel to work it, and you take that line out of the file when the work is done.",
  ],
  parameters: DropParameters,

  executionMode: "sequential",

  async execute(_toolCallId, params) {
    // The answer counts lines from one, the file counts them from zero.
    const figure = await removeTodo(
      process.cwd(),
      Math.trunc(params.line) - 1,
      params.file ?? "",
    );
    return toolResult(todoAnswerOf(figure), figure);
  },
};
