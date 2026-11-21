import { describe, expect, test } from "bun:test";

import type { Concept, MemoryKind, MemoryState } from "../types";
import { PANEL_ROWS_CAP } from "../constants";
import {
  forgetNoticeOf,
  memoriesEmptyText,
  memoriesStatusText,
} from "./panelStatus";
import type { ConceptPage, WriteOutcome } from "./store";

const concept = (name: string, over: Partial<Concept> = {}): Concept => ({
  name,
  kind: "fact" as MemoryKind,
  scope: "project",
  projectId: null,
  summary: "",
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

const stateOn = (
  concepts: Concept[],
  over: Partial<Omit<MemoryState, "projectId" | "loaded">> = {},
): MemoryState => ({
  concepts,
  loadedAt: 1,
  error: "",
  refused: 0,
  db: "/tmp/memory.db",
  projectId: "/tmp/project",
  loaded: true,
  ...over,
});

const pageOn = (concepts: Concept[], total = concepts.length): ConceptPage => ({
  concepts,
  total,
  refused: 0,
});

const outcome = (
  status: WriteOutcome["status"],
  over: Partial<WriteOutcome> = {},
): WriteOutcome => ({ status, concept: null, error: "", ...over });

describe("the memory panel's status line", () => {
  test("it counts what this window holds, and says what this project's part is", () => {
    const line = memoriesStatusText(
      stateOn([
        concept("answer-style", { scope: "global" }),
        concept("deploy-freeze"),
        concept("run-book"),
      ]),
      pageOn([concept("a"), concept("b"), concept("c")]),
      3,
      "",
    );

    expect(line).toContain("3 memories in the store");
    expect(line).toContain("2 this project's · 1 the user's");
  });

  test("a store the build can read says nothing about holes, and one with holes says so", () => {
    const clean = memoriesStatusText(
      stateOn([concept("a")]),
      pageOn([concept("a")]),
      1,
      "",
    );
    expect(clean).not.toContain("could not read");

    const ragged = memoriesStatusText(
      stateOn([concept("a")], { refused: 2 }),
      pageOn([concept("a")]),
      1,
      "",
    );
    expect(ragged).toContain("2 rows this build could not read");
  });

  test("a filtered list counts what is on screen against what the store holds", () => {
    const line = memoriesStatusText(
      stateOn([concept("a"), concept("b"), concept("c")]),
      pageOn([concept("a")], 37),
      1,
      "release",
    );
    expect(line).toContain("1 of 37 memories");

    expect(line).not.toContain("this project's");
  });

  test("a store at the cap is offered the newest first rather than a promise of the whole", () => {
    const many = Array.from({ length: PANEL_ROWS_CAP }, (_unused, at) =>
      concept(`page-${String(at)}`),
    );
    const line = memoriesStatusText(
      stateOn(many),
      pageOn(many, 400),
      PANEL_ROWS_CAP,
      "",
    );
    expect(line).toContain(`${String(400)} memories`);
    expect(line).toContain("newest first");
  });

  test("an empty store points at the call that fills it, and a filtered miss says what it looked for", () => {
    expect(memoriesEmptyText("")).toContain("memory-add");
    expect(memoriesEmptyText("stripe")).toContain('"stripe"');
  });
});

describe("what the panel's delete key answers", () => {
  test("a delete that found nothing, and a delete that was refused, are said apart", () => {
    expect(forgetNoticeOf(outcome("ok"), "run-book")).toContain("forgotten");
    expect(forgetNoticeOf(outcome("not-found"), "run-book")).toContain(
      "already gone",
    );
    expect(
      forgetNoticeOf(
        outcome("conflict", { error: "it changed under the read" }),
        "run-book",
      ),
    ).toContain("did not go");
  });
});
