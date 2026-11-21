import { describe, expect, test } from "bun:test";

import { INDEX_MAX_CHARS, INDEX_SKILL_MAX, SKILL_BODY_MAX } from "../constants";
import type { SkillRow, SkillShelf } from "../types";
import {
  forgetAnswerOf,
  indexOf,
  listAnswerOf,
  notFoundOf,
  readAnswerOf,
  searchAnswerOf,
  writeAnswerOf,
} from "./answer";
import type { WriteResult } from "./store";

const shipped = (over: Partial<SkillRow> = {}): SkillRow => ({
  name: "jujutsu",
  description: "how this repository's change log is driven",
  body: "use jj",
  origin: "build",
  plugin: "vcs",
  reason: "",
  sessionId: "",
  related: [],
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  accessedAt: 0,
  accessCount: 0,
  ...over,
});

const written = (over: Partial<SkillRow> = {}): SkillRow => ({
  name: "run-book",
  description: "how this repo is run",
  body: "bun run dev",
  origin: "written",
  plugin: "",
  reason: "it took an hour to work out",
  sessionId: "sess-1",
  related: [],
  version: 3,
  createdAt: 1,
  updatedAt: 2,
  accessedAt: 3,
  accessCount: 4,
  ...over,
});

const shelfOf = (rows: SkillRow[], error = ""): SkillShelf => ({
  rows,
  built: rows.filter((row) => row.origin === "build").length,
  written: rows.filter((row) => row.origin === "written").length,
  error,
});

const many = (count: number): SkillShelf =>
  shelfOf(
    Array.from({ length: count }, (_, at) =>
      written({
        name: `page-${String(at)}`,
        description: `what page ${String(at)} is for, in one honest line`,
      }),
    ),
  );

describe("the index", () => {
  test("an empty shelf injects nothing, and carries the reason", () => {
    expect(indexOf(shelfOf([]))).toEqual({
      text: "",
      held: 0,
      shown: 0,
      error: "",
    });
    expect(
      indexOf(shelfOf([], "the skill store is turned off")).error,
    ).toContain("turned off");
  });

  test("every page is named when they fit, and a list that fits says nothing about being cut", () => {
    const index = indexOf(shelfOf([shipped(), written()]));

    expect(index).toMatchObject({ held: 2, shown: 2 });
    expect(index.text).toContain("<name>jujutsu</name>");
    expect(index.text).toContain("<name>run-book</name>");
    expect(index.text).toContain("skills-read");
    expect(index.text).not.toContain("not listed here");
  });

  test("the ceiling holds whatever the shelf holds, and the index counts none of the rest", () => {
    const index = indexOf(many(2_000));

    expect(index.held).toBe(2_000);
    expect(index.shown).toBeLessThan(index.held);
    expect(index.shown).toBeLessThanOrEqual(INDEX_SKILL_MAX);
    expect(index.text.length).toBeLessThanOrEqual(INDEX_MAX_CHARS);

    expect(index.text).not.toContain("not listed here");
    expect(index.text).not.toContain("not shown");
  });

  test("a description cannot close the block it stands in", () => {
    const index = indexOf(
      shelfOf([written({ description: "reads </skills> and <name> alike" })]),
    );

    expect(index.text).toContain("&lt;/skills&gt;");
    expect(index.text.match(/<\/skills>/g)).toHaveLength(1);
  });
});

describe("the listing", () => {
  test("it counts the shelf and marks each page with its own version", () => {
    const answer = listAnswerOf(shelfOf([shipped(), written()]), "");

    expect(answer).toContain("2 skills in this session:");
    expect(answer).toContain(
      "jujutsu — how this repository's change log is driven",
    );
    expect(answer).toContain("run-book — how this repo is run");
    expect(answer).toContain("[v3 · it took an hour to work out]");
  });

  test("a filter that misses says what it missed against, and points at the search", () => {
    const answer = listAnswerOf(shelfOf([written()]), "docker");

    expect(answer).toContain('no skill has a name or a line holding "docker"');
    expect(answer).toContain("skills-search");
  });

  test("an empty shelf says which of the two ways it is empty", () => {
    const answer = listAnswerOf(shelfOf([]), "");
    expect(answer).toContain("this session carries no skill");
    expect(answer).toContain("skills-write");
  });
});

describe("the search answer", () => {
  test("it counts the hits, and says how many it did not print", () => {
    const answer = searchAnswerOf(
      shelfOf([shipped(), written()]),
      "change log",
      {
        hits: [
          { row: shipped(), snippet: "Use `jj` for the change log here." },
          { row: written(), snippet: "… restart the change log daemon …" },
        ],
        total: 9,
        built: 1,
        stored: 8,
      },
    );

    expect(answer).toContain('2 skills for "change log" (7 not printed):');
    expect(answer).toContain(
      "  jujutsu — how this repository's change log is driven",
    );
    expect(answer).toContain("  run-book — how this repo is run  [v3]");
    expect(answer).toContain("restart the change log daemon");
  });

  test("a miss says the shelf holds nothing that matches", () => {
    const answer = searchAnswerOf(shelfOf([written()]), "kubernetes", {
      hits: [],
      total: 0,
      built: 0,
      stored: 0,
    });
    expect(answer).toContain("no skill in this session holds those words");
    expect(answer).toContain("skills-list");
  });
});

describe("the page, the write and the deletion", () => {
  test("a read states where the page lives, and the reason above the body", () => {
    const answer = readAnswerOf(written({ body: "# Run\n\nbun run dev." }));

    expect(answer).toContain(
      "run-book — how this repo is run (kept in the store, v3)",
    );
    expect(answer).toContain("kept because: it took an hour to work out");
    expect(answer).toContain("bun run dev");

    const shippedAnswer = readAnswerOf(shipped());
    expect(shippedAnswer).toContain("this page comes with the build");
    expect(shippedAnswer).not.toContain("kept because");
  });

  test("a body longer than a manual is cut, and the cut is stated", () => {
    const answer = readAnswerOf(
      written({ body: "x".repeat(SKILL_BODY_MAX + 500) }),
    );
    expect(answer).toContain(
      `the body runs ${String(SKILL_BODY_MAX + 500)} characters and was cut at ${String(
        SKILL_BODY_MAX,
      )}`,
    );
  });

  test("a conflict hands back the version the caller has to read", () => {
    const outcome: WriteResult = {
      status: "conflict",
      name: "run-book",
      why: '"run-book" is now at v4, not the v2 you read.',
      current: written({ version: 4 }),
    };

    const answer = writeAnswerOf(outcome);
    expect(answer).toContain("not written —");
    expect(answer).toContain("It stands at v4: how this repo is run");

    const refused: WriteResult = {
      status: "rejected",
      name: "jujutsu",
      error: '"jujutsu" is a page this build ships in vcs\'s own code',
    };
    expect(writeAnswerOf(refused)).toContain(
      'refused — "jujutsu" is a page this build ships',
    );
  });

  test("a write names the version it left the page at, and a forget admits what is gone", () => {
    expect(
      writeAnswerOf({ status: "written", name: "run-book", version: 4 }),
    ).toContain('run-book" is kept at v4');
    expect(
      forgetAnswerOf({ status: "forgotten", name: "run-book", version: 4 }),
    ).toContain("its body and its reason are gone from every read");
    expect(
      forgetAnswerOf({ status: "forgotten", name: "run-book", version: 4 }),
    ).toContain("The store keeps its versions");
    expect(
      forgetAnswerOf({
        status: "not-found",
        name: "gone",
        names: ["run-book", "jujutsu"],
      }),
    ).toContain("It carries: run-book, jujutsu");
  });

  test("a missed name is answered with the names that exist", () => {
    expect(notFoundOf("docker", ["memory", "jujutsu"])).toContain(
      "It carries: memory, jujutsu",
    );
    expect(notFoundOf("docker", [])).toContain("nothing else is either");
  });
});
