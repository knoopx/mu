import { describe, expect, test } from "bun:test";

import {
  namedPathOf,
  sourceOf,
  workedNoticeOf,
  workInstruction,
} from "./instructions";
import type { TodoEntry } from "../types";

const at = (
  line: number,
  text: string,
  mark = "",
  done = false,
): TodoEntry => ({ line, text, done, mark });

describe("the source a todo row points at", () => {
  test("the file beside the run's folder keeps the short name the tools use", () => {
    expect(namedPathOf("/work/mu", "/work/mu/TODO.md")).toBe("TODO.md");
    expect(namedPathOf("/work/mu", "/work/mu/docs/NOTES.md")).toBe(
      "docs/NOTES.md",
    );
  });

  test("a list outside the run's folder keeps the path that reaches it", () => {
    expect(namedPathOf("/work/mu", "/other/TODO.md")).toBe("/other/TODO.md");
    expect(namedPathOf("/work/mu", "/work/mu")).toBe("/work/mu");
  });

  test("the source names the file and the line a tool answer prints", () => {
    expect(sourceOf("TODO.md", at(4, "one"))).toBe("TODO.md:5");
  });
});

describe("the line a todo row sends to the session", () => {
  const asked = workInstruction(
    "TODO.md",
    at(4, "Invert the session tree on Y"),
  );

  test("it names the source that defines the todo, and quotes the line", () => {
    expect(asked.split("\n")[0]).toBe("Work the todo defined at `TODO.md:5`.");
    expect(asked).toContain("The line reads `Invert the session tree on Y`.");
  });

  test("it sends the agent to the list before the work starts", () => {
    expect(asked).toContain('Read the list first with `todos(file="TODO.md")`');
  });

  test("it ends by taking the finished todo out of the file", () => {
    expect(asked).toContain(
      "When the work is done, take the todo out of TODO.md.",
    );
    expect(asked).toContain(
      '`todo-drop(line, file="TODO.md")` with `line` set to the number that read prints',
    );
  });

  test("an annotation keeps its mark in the line the agent reads", () => {
    const fix = workInstruction("TODO.md", at(9, "the panel jumps", "FIX"));

    expect(fix).toContain("The line reads `FIX: the panel jumps`");
    expect(fix).toContain("TODO.md:10");
  });
});

describe("what the panel says after the press", () => {
  test("the notice names the line and the file the todo came out of", () => {
    expect(workedNoticeOf("TODO.md", at(4, "one"))).toBe(
      "todo sent to the agent · line 5 of TODO.md",
    );
  });
});
