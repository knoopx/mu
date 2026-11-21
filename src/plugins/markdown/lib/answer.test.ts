import { describe, expect, test } from "bun:test";

import { documentAnswerOf } from "./answer";
import type { DocumentFigure } from "../types";

const figure = (over: Partial<DocumentFigure> = {}): DocumentFigure => ({
  status: "shown",
  path: "",
  text: "# Plan\n\nShip the pane.\n",
  lines: 12,
  words: 96,
  chars: 640,
  applied: 0,
  refused: 0,
  changes: [],
  error: "",
  ...over,
});

const CHANGES: DocumentFigure["changes"] = [
  { find: "## Steps", replace: "## Plan", applied: true, count: 1, reason: "" },
  {
    find: "the pane",
    replace: "the page",
    applied: false,
    count: 3,
    reason: "found 3 times — the text has to stand in one place",
  },
];

describe("a move that landed", () => {
  test("the answer says the markup is on the buffer, and states no measure of it", () => {
    const answer = documentAnswerOf(figure());

    expect(answer).toContain("buffer now holds the markup");

    expect(answer).not.toContain("12");
    expect(answer).not.toContain("96");
    expect(answer).not.toMatch(/\b\d+ (lines?|words?)\b/);
  });

  test("the answer names no file and no name, because a buffer has neither", () => {
    const answer = documentAnswerOf(figure());

    expect(answer).not.toContain("file");
    expect(answer).not.toContain("saved");
    expect(answer).not.toContain("watched");
  });

  test("the answer says the rule a change has to meet, and nothing else", () => {
    const answer = documentAnswerOf(figure());

    expect(answer).toContain("stands exactly once");
    expect(answer).not.toContain("pane");
  });
});

describe("an edit", () => {
  test("a change that did not apply is named, with the reason that explains it", () => {
    const answer = documentAnswerOf(
      figure({ changes: CHANGES, applied: 1, refused: 1 }),
    );

    expect(answer).toContain("did not apply");
    expect(answer).toContain("`the pane`");
    expect(answer).toContain("found 3 times");
  });

  test("a call whose changes all landed says so, and names none of them", () => {
    const answer = documentAnswerOf(
      figure({ changes: [CHANGES[0]!], applied: 1 }),
    );

    expect(answer).toContain("Every change applied");
    expect(answer).not.toContain("## Steps");
    expect(answer).not.toContain("1 applied");
  });

  test("a change's text is printed on one line, so the sentence stays a sentence", () => {
    const answer = documentAnswerOf(
      figure({
        changes: [
          {
            find: "one line\n  the next line\n    and a third",
            replace: "x",
            applied: false,
            count: 0,
            reason: "found nowhere — the text has to stand in one place",
          },
        ],
        refused: 1,
      }),
    );

    expect(answer).toContain("one line the next line and a third");
    expect(answer).toContain("found nowhere");
  });

  test("a call where nothing applied says so, rather than saying some landed", () => {
    const answer = documentAnswerOf(
      figure({ changes: [CHANGES[1]!], refused: 1 }),
    );

    expect(answer).toContain("No change applied.");
  });
});

describe("a refusal", () => {
  test("the reason is the answer, and the pane's rules are not stapled to it", () => {
    const answer = documentAnswerOf(
      figure({
        status: "refused",
        error: "found 3 times — the text has to stand in one place",
        changes: [{ ...CHANGES[1]! }],
        refused: 1,
      }),
    );

    expect(answer).toContain("refused");
    expect(answer).toContain(
      "found 3 times — the text has to stand in one place",
    );
    expect(answer).not.toContain("exactly once");
  });
});

describe("an empty buffer", () => {
  test("the empty state says what fills it, and says it once", () => {
    const answer = documentAnswerOf(
      figure({ status: "empty", lines: 0, words: 0, chars: 0 }),
    );

    expect(answer).toContain("no markup");
    expect(answer.match(/pane/g)?.length).toBe(1);
  });
});
