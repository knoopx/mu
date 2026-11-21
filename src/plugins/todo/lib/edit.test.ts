import { fakeDisk } from "../../../../test/disk";
import { describe, expect, test } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { todoAnswerOf } from "./answer";
import { addTodo, listTodos, removeTodo } from "./edit";
import { readTodoFile, todoPathOf } from "./file";

const folder = (): string => fakeDisk.folder("mu-todo-file");

const LIST = ["# TODO", "", "- one", "- two", ""].join("\n");

describe("the list file", () => {
  test("no name given means TODO.md beside the folder the run stands in", () => {
    expect(todoPathOf("/work/mu")).toBe("/work/mu/TODO.md");
    expect(todoPathOf("/work/mu", "docs/NOTES.md")).toBe(
      "/work/mu/docs/NOTES.md",
    );
    expect(todoPathOf("/work/mu", "/elsewhere/TODO.md")).toBe(
      "/elsewhere/TODO.md",
    );
  });

  test("a list that is not there is not an error, and it holds no todos", async () => {
    const file = await readTodoFile(folder());

    expect(file.exists).toBe(false);
    expect(file.error).toBe("");
    expect(file.todos).toEqual([]);
  });

  test("a binary file is refused as a list", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), "- one\n\0\n");

    const file = await readTodoFile(at);
    expect(file.error).toContain("binary");
  });
});

describe("reading and writing the list", () => {
  test("the read answers with each todo and the line the file holds it at", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), LIST);

    const { figure, file } = await listTodos(at);

    expect(figure.state).toBe("listed");
    expect(figure.total).toBe(2);
    expect(todoAnswerOf(figure, file.todos)).toBe(
      [`${join(at, "TODO.md")} holds 2 todos.`, "3. one", "4. two"].join("\n"),
    );
  });

  test("a list that is not there is stated as not being there", async () => {
    const at = folder();
    const { figure } = await listTodos(at);

    expect(figure.state).toBe("listed");
    expect(todoAnswerOf(figure)).toContain("is not in this folder yet");
  });

  test("adding a todo writes one line and says where it went", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), LIST);

    const figure = await addTodo(at, "  three   todos  ");

    expect(figure.state).toBe("added");
    expect(figure.line).toBe(4);
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(
      "# TODO\n\n- one\n- two\n- three todos\n",
    );
    expect(todoAnswerOf(figure)).toContain("line 5");
  });

  test("adding to a list that is not there writes the file", async () => {
    const at = folder();

    const figure = await addTodo(at, "first");

    expect(figure.state).toBe("added");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe("- first\n");
  });

  test("an annotation is written whole, and the read states its kind", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), "# TODO\n\n- one\n");

    const figure = await addTodo(at, "FIXME: the panel jumps to the end");

    expect(figure.state).toBe("added");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(
      "# TODO\n\n- one\nFIXME: the panel jumps to the end\n",
    );

    const read = await listTodos(at);
    expect(todoAnswerOf(read.figure, read.file.todos)).toContain(
      "4. FIXME: the panel jumps to the end",
    );
  });

  test("an annotation line drops like a bullet line", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), "- one\nFIX: the panel\n- three\n");

    const figure = await removeTodo(at, 1);

    expect(figure.state).toBe("dropped");
    expect(figure.written).toBe("FIX: the panel");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe("- one\n- three\n");
  });

  test("words that are not a todo are refused, and the file keeps what it held", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), LIST);

    const figure = await addTodo(at, "---");

    expect(figure.state).toBe("refused");
    expect(figure.error).toBe("a line of dashes is a rule, not a todo");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(LIST);
  });

  test("dropping a todo takes the line the answer named, in its counted form", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), LIST);

    const figure = await removeTodo(at, 2);

    expect(figure.state).toBe("dropped");
    expect(figure.written).toBe("- one");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe("# TODO\n\n- two\n");
    expect(todoAnswerOf(figure)).toContain("1 todos left");
  });

  test("a heading is refused as a todo, so it cannot go out by accident", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), LIST);

    const figure = await removeTodo(at, 0);

    expect(figure.state).toBe("refused");
    expect(figure.error).toContain("is not a todo");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(LIST);
  });

  test("a line outside the file is refused with the count of lines it holds", async () => {
    const at = folder();
    writeFileSync(join(at, "TODO.md"), LIST);

    const figure = await removeTodo(at, 40);

    expect(figure.state).toBe("refused");
    expect(figure.error).toContain("which holds 5 lines");
  });
});
