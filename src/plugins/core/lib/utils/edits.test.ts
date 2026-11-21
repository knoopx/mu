import { describe, expect, test } from "bun:test";

import {
  appliedOf,
  applyEdits,
  countOf,
  editText,
  firstReasonOf,
  refusalWords,
  refusedOf,
  type RefusalWords,
} from "./edits";

const WORDS: RefusalWords = {
  empty: "no text named",
  absent: "not in the text",
  multiple: (count) => `found ${String(count)} times`,
};

describe("counting a change's text", () => {
  test("a string is counted literally, with no metacharacter meaning anything", () => {
    expect(countOf("a.b and x.b and .b", ".b")).toBe(3);
    expect(countOf("(plan) (plan)", "(plan)")).toBe(2);
  });

  test("an empty string is not found anywhere, so no change can match everything", () => {
    expect(countOf("one\ntwo", "")).toBe(0);
  });

  test("overlapping text is counted once per occurrence, not per letter it shares", () => {
    expect(countOf("aa aa", "aa")).toBe(2);
  });
});

describe("applying edits", () => {
  test("a change whose text stands once lands, and says so", () => {
    const moved = applyEdits(
      "Ship the pane.",
      [{ find: "the pane", replace: "the page" }],
      WORDS,
    );

    expect(moved.text).toBe("Ship the page.");
    expect(moved.results).toEqual([
      {
        find: "the pane",
        replace: "the page",
        applied: true,
        count: 1,
        reason: "",
      },
    ]);
  });

  test("a refusal is stated in the caller's own words, and the count is in them", () => {
    const text = "ship it\nship it\nship it";
    const moved = applyEdits(
      text,
      [{ find: "ship it", replace: "send it" }],
      WORDS,
    );

    expect(moved.text).toBe(text);
    expect(moved.results[0]?.reason).toBe("found 3 times");
    expect(
      applyEdits(text, [{ find: "nope", replace: "x" }], WORDS).results[0]
        ?.reason,
    ).toBe("not in the text");
    expect(
      applyEdits(text, [{ find: "", replace: "x" }], WORDS).results[0]?.reason,
    ).toBe("no text named");
  });

  test("a replacement that spells a regex group stays text", () => {
    const moved = applyEdits(
      "one",
      [{ find: "one", replace: "$& two" }],
      WORDS,
    );

    expect(moved.text).toBe("$& two");
  });

  test("edits run in order, each against the text the one before it left", () => {
    const moved = applyEdits(
      "## Steps\n\n- one\n",
      [
        { find: "## Steps", replace: "## Plan" },
        { find: "- one", replace: "- one, done" },
        { find: "- one, done", replace: "- one, done and tested" },
      ],
      WORDS,
    );

    expect(moved.text).toBe("## Plan\n\n- one, done and tested\n");
    expect(appliedOf(moved.results)).toBe(3);
  });

  test("an empty replace deletes what it found", () => {
    const moved = applyEdits(
      "keep\n\ndrop\n",
      [{ find: "drop\n", replace: "" }],
      WORDS,
    );

    expect(moved.text).toBe("keep\n\n");
    expect(moved.results[0]?.applied).toBe(true);
  });

  test("the counts answer for the whole list", () => {
    const moved = applyEdits(
      "a\nb\nc",
      [
        { find: "a", replace: "A" },
        { find: "nope", replace: "x" },
        { find: "b", replace: "B" },
      ],
      WORDS,
    );

    expect(appliedOf(moved.results)).toBe(2);
    expect(refusedOf(moved.results)).toBe(1);
    expect(firstReasonOf(moved.results)).toBe("not in the text");
  });

  test("an edit list of one that was refused leaves the text exactly as it stood", () => {
    const moved = applyEdits(
      "steady",
      [{ find: "gone", replace: "moved" }],
      WORDS,
    );

    expect(moved.text).toBe("steady");
  });
});

describe("the shared refusal words", () => {
  test("a refusal names the text the change was looked for in", () => {
    expect(refusalWords("document").absent).toBe("not found in the document");
    expect(refusalWords("source").absent).toBe("not found in the source");
    expect(refusalWords("source").empty).toBe("names no text to find");
    expect(refusalWords("source").multiple(3)).toBe(
      "found 3 times — the text has to stand in one place",
    );
  });

  test("editText lands a change and reports the text it changed", () => {
    const moved = editText(
      "Ship the pane.",
      [{ find: "the pane", replace: "the page" }],
      "document",
    );

    expect(moved.text).toBe("Ship the page.");
    expect(appliedOf(moved.results)).toBe(1);
  });

  test("editText refuses text the source does not hold", () => {
    const moved = editText(
      "flowchart TD",
      [{ find: "gone", replace: "x" }],
      "source",
    );

    expect(moved.text).toBe("flowchart TD");
    expect(moved.results[0]?.reason).toBe("not found in the source");
  });
});
