import { describe, expect, test } from "bun:test";

import {
  addedTextOf,
  droppedTextOf,
  isTodoLine,
  todoTextOf,
  todosOf,
} from "./document";

const LIST = [
  "# TODO",
  "",
  "## The window",
  "",
  "- Invert the session tree on Y",
  "- Show a jump-to-latest button",
  "",
  "---",
  "",
  "## Guardrails",
  "",
  "- [x] A rule can ask instead of block",
  "- [ ] A rule can rewrite find into fd",
  "",
].join("\n");

describe("the to-do document", () => {
  test("a line is a todo when it opens with a dash and says something", () => {
    expect(isTodoLine("- a todo")).toBe(true);
    expect(isTodoLine("  - indented todo")).toBe(true);
    expect(isTodoLine("- [ ] a boxed todo")).toBe(true);

    expect(isTodoLine("-")).toBe(false);
    expect(isTodoLine("-   ")).toBe(false);
    expect(isTodoLine("---")).toBe(false);
    expect(isTodoLine("## A heading")).toBe(false);
    expect(isTodoLine("a sentence, not a todo")).toBe(false);
  });

  test("the read keeps each todo's place in the file, its words and its section", () => {
    const todos = todosOf(LIST);

    expect(todos.map((todo) => todo.text)).toEqual([
      "Invert the session tree on Y",
      "Show a jump-to-latest button",
      "A rule can ask instead of block",
      "A rule can rewrite find into fd",
    ]);

    expect(todos.map((todo) => todo.line)).toEqual([4, 5, 11, 12]);

    expect(todos.map((todo) => todo.done)).toEqual([false, false, true, false]);
  });

  test("the rule of dashes between sections is not a todo", () => {
    expect(todosOf(LIST)).toHaveLength(4);
    expect(todosOf("---\n---\n")).toHaveLength(0);
  });

  test("an empty file and a file of prose hold no todos", () => {
    expect(todosOf("")).toEqual([]);
    expect(todosOf("nothing but a paragraph\n")).toEqual([]);
  });
});

// The annotations a code comment carries a wanted change in are todos too, so a
// list written beside the code, and a scan of the code's own comments, read the
// same way.
describe("the annotations a file carries", () => {
  const FORMS = [
    "TODO: a mail plugin over imapflow",
    "// TODO: a mail plugin over imapflow",
    "# FIXME: the panel jumps to the end",
    "/* HACK: the wasm shim holds the pointer",
    " * XXX: the reader stops at 8 KB",
    "-- FIX: the query keeps its spaces",
    "- TODO: a debugger api",
    "- [ ] FIX: the row under the cursor",
  ];

  test("every form reads as a todo, and the word says its kind", () => {
    expect(FORMS.filter((line) => !isTodoLine(line))).toEqual([]);

    const todos = todosOf(FORMS.join("\n"));
    expect(todos.map((todo) => todo.mark)).toEqual([
      "TODO",
      "TODO",
      "FIXME",
      "HACK",
      "XXX",
      "FIX",
      "TODO",
      "FIX",
    ]);

    expect(todos.map((todo) => todo.text)).toEqual([
      "a mail plugin over imapflow",
      "a mail plugin over imapflow",
      "the panel jumps to the end",
      "the wasm shim holds the pointer",
      "the reader stops at 8 KB",
      "the query keeps its spaces",
      "a debugger api",
      "the row under the cursor",
    ]);

    expect(todos.map((todo) => todo.done)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  test("prose that only says the word, or marks it another way, is not a todo", () => {
    for (const line of [
      "todo lists are a fine way to work",
      "NOTE: the file is markdown",
      "see the TODO: it is below",
      "TODO without a colon",
      '"TODO": not a marker either',
    ])
      expect(isTodoLine(line)).toBe(false);
  });

  test("an annotation keeps its own shape when the file gains it", () => {
    const next = addedTextOf(
      "# TODO\n\n- one plain todo\n",
      "FIX: the panel jumps",
    );

    expect(next.split("\n")).toEqual([
      "# TODO",
      "",
      "- one plain todo",
      "FIX: the panel jumps",
      "",
    ]);

    expect(todosOf(next).at(-1)).toEqual({
      line: 3,
      text: "the panel jumps",
      done: false,
      mark: "FIX",
    });
  });

  test("an annotation in a list of bullets drops like any other line", () => {
    const next = droppedTextOf("- one\nFIX: the panel\n- three\n", 1);
    expect(next).toBe("- one\n- three\n");
  });
});

describe("the words a todo takes", () => {
  test("the line is cut to one line of words, and its own dash is not repeated", () => {
    expect(todoTextOf("  invert   the   session  tree  ")).toEqual({
      text: "invert the session tree",
      error: "",
    });

    expect(todoTextOf("- already has a dash")).toEqual({
      text: "already has a dash",
      error: "",
    });
  });

  test("no words, a rule of dashes and an over-long line are refused by name", () => {
    expect(todoTextOf("   ").error).toBe("the todo has no words");
    expect(todoTextOf("-----").error).toBe(
      "a line of dashes is a rule, not a todo",
    );

    const long = todoTextOf("w".repeat(300));
    expect(long.text).toBe("");
    expect(long.error).toContain("240");
  });
});

describe("writing a line", () => {
  test("a plain file grows one line, and its trailing blanks go", () => {
    const next = addedTextOf("- first\n\n", "second");

    expect(next).toBe("- first\n- second\n");
    expect(todosOf(next).map((todo) => todo.text)).toEqual(["first", "second"]);
  });

  test("the new line goes under the last todo, so sections keep their own", () => {
    const next = addedTextOf(
      ["## Now", "- one", "", "## Later", "- two", ""].join("\n"),
      "three",
    );

    expect(next.split("\n")).toEqual([
      "## Now",
      "- one",
      "",
      "## Later",
      "- two",
      "- three",
      "",
    ]);
  });

  test("a file with prose and no todo gains its first line at the end", () => {
    const next = addedTextOf("# TODO\n\nThe list below.\n", "first todo");

    expect(next).toBe("# TODO\n\nThe list below.\n- first todo\n");
    expect(todosOf(next).at(-1)?.text).toBe("first todo");
  });

  test("a file that is not there yet is written with the todo as its first line", () => {
    expect(addedTextOf("", "first todo")).toBe("- first todo\n");
  });

  test("dropping a line takes that line and moves nothing else", () => {
    const next = droppedTextOf(LIST, 5);

    expect(next.split("\n")[4]).toBe("- Invert the session tree on Y");
    expect(next.split("\n")[5]).toBe("");
    expect(todosOf(next).map((todo) => todo.text)).toEqual([
      "Invert the session tree on Y",
      "A rule can ask instead of block",
      "A rule can rewrite find into fd",
    ]);
  });

  test("a line outside the file leaves the file as it was", () => {
    expect(droppedTextOf("- one\n", 9)).toBe("- one\n");
    expect(droppedTextOf("- one\n", -1)).toBe("- one\n");
  });
});
