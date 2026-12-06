// The to-do tools read and write one text file through `node:fs/promises`, which the
// test setup hands the in-memory volume — so these tests write real files, into a
// folder no machine has, and assert what came back out of them.
import { beforeEach, describe, expect, test } from "vitest";
import { FAKE_TMP, fakeDisk } from "../../../../test/disk";
import { todoAddCommand, todoDropCommand, todosCommand } from "./todos";

let folder = 0;
let list = "";

const fresh = (text?: string): string => {
  folder += 1;
  list = `${FAKE_TMP}/todos-${String(folder)}.md`;
  if (text !== undefined) fakeDisk.hold(list, text);
  return list;
};

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const execute = (command as { execute: (...args: unknown[]) => Promise<unknown> })
    .execute;
  const result = (await execute("call", params, undefined, undefined, {})) as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

beforeEach(() => {
  fakeDisk.drop(FAKE_TMP);
  fakeDisk.holdFolder(FAKE_TMP);
});

describe("todos", () => {
  test("it says so when the list is not there yet", async () => {
    const answer = await call(todosCommand, { file: fresh() });
    expect(answer.details.exists).toBe(false);
    expect(answer.text).toContain("is not in this folder yet");
    expect(answer.text).toContain("`todo-add` writes the first line there");
  });

  test("it lists each todo with the line the file holds it at", async () => {
    const answer = await call(todosCommand, {
      file: fresh("# My list\n\n- first todo\n- second todo\n\nProse.\n"),
    });
    expect(answer.details.state).toBe("listed");
    expect(answer.details.total).toBe(2);
    expect(answer.text).toContain("holds 2 todos");
    expect(answer.text).toContain("3. first todo");
    expect(answer.text).toContain("4. second todo");
  });

  test("it reads an annotation as a todo and marks it done when boxed", async () => {
    const answer = await call(todosCommand, {
      file: fresh("- [x] finished\n// TODO: still to do\n"),
    });
    expect(answer.details.total).toBe(2);
    expect(answer.text).toContain("1. finished [done]");
    expect(answer.text).toContain("2. TODO: still to do");
  });

  test("it refuses a list that is a directory", async () => {
    const path = fresh();
    fakeDisk.holdFolder(path);
    const answer = await call(todosCommand, { file: path });
    expect(answer.details.state).toBe("refused");
    expect(answer.text).toContain("is a directory");
  });

  test("it refuses a list that is not text", async () => {
    const answer = await call(todosCommand, { file: fresh("a\0b") });
    expect(answer.details.state).toBe("refused");
    expect(answer.text).toContain("that file is binary");
  });

  test("it stops a read that was told to stop", async () => {
    const file = fresh("- a todo\n");
    const controller = new AbortController();
    controller.abort();
    const execute = (
      todosCommand as { execute: (...args: unknown[]) => Promise<unknown> }
    ).execute;
    const result = (await execute(
      "call",
      { file },
      controller.signal,
      undefined,
      {},
    )) as { details: { state: string; error: string } };
    expect(result.details.state).toBe("refused");
    expect(result.details.error).toBe("the read was stopped");
  });
});

describe("todo-add", () => {
  test("it refuses words with nothing in them", async () => {
    const answer = await call(todoAddCommand, {
      todo: "   ",
      file: fresh("- a todo\n"),
    });
    expect(answer.details.state).toBe("refused");
    expect(answer.text).toContain("the todo has no words");
  });

  test("it refuses a line of dashes, which is a rule", async () => {
    const answer = await call(todoAddCommand, { todo: "---", file: fresh() });
    expect(answer.details.state).toBe("refused");
    expect(answer.text).toContain("a line of dashes is a rule, not a todo");
  });

  test("it refuses a todo past the length one holds", async () => {
    const answer = await call(todoAddCommand, {
      todo: "x".repeat(241),
      file: fresh(),
    });
    expect(answer.details.state).toBe("refused");
    expect(answer.text).toContain("a todo is at most 240 characters");
  });

  test("it writes the line under the last todo, so sections keep their place", async () => {
    const file = fresh("## Work\n\n- first todo\n\n## Later\n");
    const answer = await call(todoAddCommand, { todo: "second todo", file });
    expect(answer.details.state).toBe("added");
    expect(answer.text).toContain("at line 4");
    expect(answer.text).toContain("- second todo");
    expect(answer.text).toContain("2 todos in the file");
    expect(fakeDisk.paths()).toContain(file);
  });

  test("it writes an annotation as an annotation, without a dash of its own", async () => {
    const file = fresh("- first todo\n");
    const answer = await call(todoAddCommand, {
      todo: "FIX: the panel jumps",
      file,
    });
    expect(answer.text).toContain("- FIX: the panel jumps");
    expect(answer.text).not.toContain("-- FIX");
  });

  test("it writes the first line of a list that is not there yet", async () => {
    const file = fresh();
    const answer = await call(todoAddCommand, { todo: "the first one", file });
    expect(answer.details.state).toBe("added");
    expect(answer.text).toContain("at line 1");
    expect(answer.text).toContain("1 todos in the file");
  });

  test("it does not repeat a dash the caller wrote", async () => {
    const answer = await call(todoAddCommand, { todo: "- already dashed", file: fresh() });
    expect(answer.details.written).toBe("already dashed");
  });
});

describe("todo-drop", () => {
  test("it refuses a line outside the file, and says how long it is", async () => {
    const answer = await call(todoDropCommand, { line: 9, file: fresh("- a todo\n") });
    expect(answer.details.state).toBe("refused");
    expect(answer.text).toContain("line 9 is not a line of");
    expect(answer.text).toContain("which holds 2 lines");
  });

  test("it refuses a line that is not a todo, so prose cannot go out", async () => {
    const answer = await call(todoDropCommand, {
      line: 1,
      file: fresh("# A heading\n- a todo\n"),
    });
    expect(answer.details.state).toBe("refused");
    expect(answer.text).toContain("is not a todo");
  });

  test("it takes the named line out and says what is left", async () => {
    const file = fresh("- first todo\n- second todo\n");
    const answer = await call(todoDropCommand, { line: 1, file });
    expect(answer.details.state).toBe("dropped");
    expect(answer.details.total).toBe(1);
    expect(answer.text).toContain("at line 1");
    expect(answer.text).toContain("1 todos left in the file");
  });

  test("it leaves the rest of the file where it was", async () => {
    const file = fresh("## Work\n\n- first todo\n- second todo\n");
    await call(todoDropCommand, { line: 4, file });
    const kept = await call(todosCommand, { file });
    expect(kept.text).toContain("3. first todo");
    expect(kept.text).toContain("holds 1 todos");
  });
});