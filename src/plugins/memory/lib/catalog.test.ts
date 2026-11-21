import { describe, expect, test } from "bun:test";

import { RECORD_MAX_CHARS } from "../constants";
import { catalogOf, indexLinesOf, lineOf } from "./catalog";
import type { Concept } from "../types";

const concept = (name: string, over: Partial<Concept> = {}): Concept => ({
  name,
  kind: "fact",
  scope: "project",
  projectId: null,
  summary: `${name} is remembered because it was checked once and never argued about since`,
  details: "",
  tags: [],
  attributes: [],
  links: [],
  importance: 50,
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  accessedAt: 0,
  accessCount: 0,
  sessionId: "",
  writeReason: "",
  ...over,
});

describe("the index", () => {
  test("an empty store injects nothing at all", () => {
    const catalog = catalogOf([]);
    expect(catalog.text).toBe("");
    expect(catalog.lines).toEqual([]);
  });

  test("the index leads with this project's record of the highest importance", () => {
    const lines = indexLinesOf([
      concept("loud", { importance: 99 }),
      concept("quiet", { importance: 1 }),
    ]);
    expect(lines[0].name).toBe("loud");
  });

  test("an index line is one line, whatever the record's summary is", () => {
    const line = lineOf(
      concept("multi", {
        summary: "rotate the keys\nevery quarter\tand restart the runner",
        tags: ["ops", "security", "quarterly", "extra"],
      }),
    );
    expect(line.summary).toBe(
      "rotate the keys every quarter and restart the runner",
    );

    expect(line.tags).toEqual(["ops", "security", "quarterly"]);
  });

  test("a line names the record, its scope and kind, its tags and its summary", () => {
    const catalog = catalogOf([
      concept("key-rotation", {
        kind: "procedure",
        tags: ["ops", "security"],
      }),
    ]);
    expect(catalog.text).toContain(
      "- key-rotation [project/procedure; ops,security]:" +
        " key-rotation is remembered because it was checked once and never argued about since",
    );
  });

  test("one cap covers every kind, and the cut is stated", () => {
    const many = Array.from({ length: 400 }, (_unused, at) =>
      concept(`record-${String(at)}`, { importance: at }),
    );
    const catalog = catalogOf(many, RECORD_MAX_CHARS);

    expect(catalog.text.length).toBeLessThanOrEqual(RECORD_MAX_CHARS);
    expect(catalog.held).toBe(400);
    expect(catalog.dropped).toBeGreaterThan(0);

    expect(catalog.text).toContain(
      `Showing ${String(catalog.lines.length)} of 400; run \`memory-catalog\` for the rest.`,
    );
  });

  test("a skill page stands in the same index as a record, and says it is a page", () => {
    const catalog = catalogOf([
      concept("split-a-squashed-change", {
        kind: "skill",
        scope: "global",
        summary: "split one huge squash into per-feature commits",
      }),
    ]);

    expect(catalog.lines[0].kind).toBe("skill");
    expect(catalog.text).toContain(
      "- split-a-squashed-change [global/skill]:",
    );
    expect(catalog.text).toContain("kind `skill`");
  });

  test("a store that fits says nothing about being cut", () => {
    const catalog = catalogOf([concept("one"), concept("two")]);
    expect(catalog.dropped).toBe(0);
    expect(catalog.lines.length).toBe(2);
  });
});
