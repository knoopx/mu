import { describe, expect, test } from "bun:test";

import { applyChanges, figureOf, measureOf } from "./buffer";

const DOC = [
  "# Plan",
  "",
  "Ship the pane.",
  "",
  "- write it",
  "- test it",
].join("\n");

describe("the measures", () => {
  test("an empty buffer counts nothing, in every measure", () => {
    expect(measureOf("")).toEqual({ lines: 0, words: 0, chars: 0 });
  });

  test("a blank line is a line and not a word", () => {
    const measure = measureOf("one two\n\nthree\n");

    expect(measure.lines).toBe(3);
    expect(measure.words).toBe(3);
  });

  test("the characters are the markup's own, newlines included", () => {
    expect(measureOf("ab\ncd").chars).toBe(5);
  });

  test("a trailing newline is how text ends, not an extra line of the page", () => {
    expect(measureOf("one\ntwo\n").lines).toBe(2);
    expect(measureOf("one\ntwo").lines).toBe(2);
    expect(measureOf("one\n\n").lines).toBe(2);
  });
});

describe("applying changes", () => {
  test("a change whose text stands once lands, and says so", () => {
    const moved = applyChanges("Ship the pane.", [
      { find: "the pane", replace: "the page" },
    ]);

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

  test("a change whose text stands nowhere is refused as not found", () => {
    const moved = applyChanges(DOC, [{ find: "the disk", replace: "x" }]);

    expect(moved.text).toBe(DOC);
    expect(moved.results[0]?.applied).toBe(false);
    expect(moved.results[0]?.count).toBe(0);
    expect(moved.results[0]?.reason).toBe("not found in the document");
  });

  test("a change whose text stands twice is refused with the count, and moves nothing", () => {
    const text = "ship it\nship it\n";
    const moved = applyChanges(text, [
      { find: "ship it", replace: "ship the pane" },
    ]);

    expect(moved.text).toBe(text);
    expect(moved.results[0]?.count).toBe(2);
    expect(moved.results[0]?.reason).toBe(
      "found 2 times — the text has to stand in one place",
    );
  });

  test("changes run in order, each against the text the one before it left", () => {
    const moved = applyChanges("## Steps\n\n- one\n", [
      { find: "## Steps", replace: "## Plan" },
      { find: "- one", replace: "- one, done" },
      { find: "- one, done", replace: "- one, done and tested" },
    ]);

    expect(moved.text).toBe("## Plan\n\n- one, done and tested\n");
    expect(moved.results.filter((result) => result.applied).length).toBe(3);
  });

  test("a change whose find is empty is refused, and is never an insert", () => {
    const moved = applyChanges(DOC, [{ find: "", replace: "junk" }]);

    expect(moved.text).toBe(DOC);
    expect(moved.results[0]?.reason).toBe("names no text to find");
  });

  test("an empty replace deletes what it found", () => {
    const moved = applyChanges("keep\n\ndrop\n", [
      { find: "drop\n", replace: "" },
    ]);

    expect(moved.text).toBe("keep\n\n");
    expect(moved.results[0]?.applied).toBe(true);
  });
});

describe("the figure a call answers with", () => {
  test("no text, no changes, no reason: the empty state", () => {
    expect(figureOf("")).toEqual({
      status: "empty",
      path: "",
      text: "",
      lines: 0,
      words: 0,
      chars: 0,
      applied: 0,
      refused: 0,
      changes: [],
      error: "",
    });
  });

  test("a page is measured off the text, and carries no change of its own", () => {
    const figure = figureOf(DOC);

    expect(figure.status).toBe("shown");
    // The text rides the figure, so the pane can fold an edit onto it later.
    expect(figure.text).toBe(DOC);
    expect(figure.path).toBe("");
    expect(figure.lines).toBe(6);
    expect(figure.words).toBe(11);
    expect(figure.chars).toBe(DOC.length);
    expect(figure.changes).toEqual([]);
  });

  test("the applied and refused counts are read off the changes, not passed in", () => {
    const figure = figureOf(DOC, [
      { find: "a", replace: "b", applied: true, count: 1, reason: "" },
      { find: "c", replace: "d", applied: true, count: 1, reason: "" },
      {
        find: "e",
        replace: "f",
        applied: false,
        count: 0,
        reason: "not found",
      },
    ]);

    expect(figure.applied).toBe(2);
    expect(figure.refused).toBe(1);
    expect(figure.status).toBe("shown");
  });

  test("a refusal is the state, and the text it left standing is still measured", () => {
    const figure = figureOf(
      DOC,
      [
        {
          find: "x",
          replace: "y",
          applied: false,
          count: 2,
          reason: "found 2 times",
        },
      ],
      "found 2 times — the text has to stand in one place",
    );

    expect(figure.status).toBe("refused");
    expect(figure.chars).toBe(DOC.length);
    expect(figure.applied).toBe(0);
    expect(figure.refused).toBe(1);
  });

  test("the changes are copied out, so a caller cannot write into the answer it was handed", () => {
    const changes = [
      { find: "a", replace: "b", applied: true, count: 1, reason: "" },
    ];
    const figure = figureOf(DOC, changes);

    figure.changes.push({
      find: "c",
      replace: "d",
      applied: false,
      count: 0,
      reason: "",
    });

    expect(changes.length).toBe(1);
  });
});
