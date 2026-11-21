import { describe, expect, test } from "bun:test";

import {
  ascendMode,
  draftMode,
  isBandMode,
  isPanelMode,
  panelDescendedFrom,
  panelIndex,
  panelIsWorkedOn,
  panelQuery,
  pickMode,
  standingTarget,
  transition,
  type ComposerMode,
} from "./mode";

const stack: ComposerMode = {
  kind: "pick",
  target: "changes",
  index: 3,
  query: "READ",
  under: [],
};

const inPane = transition(stack, { type: "descend", target: "revset" });

describe("descending into a pane", () => {
  test("the pane takes the band and keeps the way back", () => {
    expect(inPane).toEqual({
      kind: "pick",
      target: "revset",
      index: 0,
      query: "",
      under: [{ target: "changes", index: 3, query: "READ" }],
    });
  });

  test("a way back of two frames pops one level at a time", () => {
    const deeper = transition(inPane, {
      type: "descend",
      target: "bookmark",
    });
    expect(deeper).toEqual({
      kind: "pick",
      target: "bookmark",
      index: 0,
      query: "",
      under: [
        { target: "changes", index: 3, query: "READ" },
        { target: "revset", index: 0, query: "" },
      ],
    });

    expect(ascendMode(deeper)).toEqual(inPane);
    expect(ascendMode(ascendMode(deeper))).toEqual(stack);
  });

  test("a second delivery of the same press descends nowhere", () => {
    expect(transition(inPane, { type: "descend", target: "revset" })).toEqual(
      inPane,
    );
  });

  test("the draft has no list to descend out of", () => {
    expect(
      transition(draftMode(), { type: "descend", target: "revset" }),
    ).toEqual(draftMode());
  });
});

describe("coming back up", () => {
  test("Escape returns to the panel, on its row and with its filter", () => {
    const typed = transition(inPane, { type: "setQuery", query: "mine()" });
    expect(ascendMode(typed)).toEqual(stack);
  });

  test("a pick that closes the pane answers the panel it came from", () => {
    expect(ascendMode(inPane)).toEqual(stack);
  });

  test("a panel a chord opened leaves the composer", () => {
    expect(ascendMode(pickMode("file"))).toEqual(draftMode());
  });
});

describe("which list the reader is working on", () => {
  test("every panel on the way back is still the one being read", () => {
    const deeper = transition(inPane, {
      type: "descend",
      target: "bookmark",
    });
    expect(panelIsWorkedOn(inPane, "changes")).toBe(true);
    expect(panelIsWorkedOn(inPane, "revset")).toBe(true);
    expect(panelIsWorkedOn(deeper, "changes")).toBe(true);
    expect(panelIsWorkedOn(deeper, "revset")).toBe(true);
    expect(panelIsWorkedOn(inPane, "file")).toBe(false);
  });

  test("no panel is being read in the draft", () => {
    expect(panelIsWorkedOn(draftMode(), "changes")).toBe(false);
  });

  test("the descent names the panel a pane answers to", () => {
    expect(panelDescendedFrom(inPane)).toEqual({
      target: "changes",
      index: 3,
      query: "READ",
    });
    expect(panelDescendedFrom(pickMode("file"))).toBeNull();
  });
});

describe("a draft composer of its own", () => {
  const list = pickMode("todo", "ask");

  const drafting = transition(list, { type: "openCompose", target: "todo" });

  test("the ask stands a fresh line, and keeps the band as the way back", () => {
    expect(drafting).toEqual({
      kind: "compose",
      target: "todo",
      query: "",
      under: [{ target: "todo", index: 0, query: "ask" }],
    });
  });

  test("the words typed are the line's, and no row cursor rides along", () => {
    const typed = transition(drafting, {
      type: "setQuery",
      query: "show the plan",
    });

    expect(typed).toEqual({
      kind: "compose",
      target: "todo",
      query: "show the plan",
      under: [{ target: "todo", index: 0, query: "ask" }],
    });
    expect(panelQuery(typed)).toBe("show the plan");
    expect(transition(typed, { type: "move", delta: 1, count: 4 })).toEqual(
      typed,
    );
    expect(panelIndex(typed, 4)).toBe(0);
  });

  test("a second ask stands a new line, on the same way back", () => {
    const typed = transition(drafting, {
      type: "setQuery",
      query: "half a thought",
    });

    expect(transition(typed, { type: "openCompose", target: "todo" })).toEqual(
      drafting,
    );
  });

  test("the way back leads to the band that stood, and out to the draft", () => {
    expect(ascendMode(drafting)).toEqual(list);
    expect(
      ascendMode(
        transition(draftMode(), { type: "openCompose", target: "todo" }),
      ),
    ).toEqual(draftMode());
  });

  test("it is the composer itself, and never a band standing over the line", () => {
    expect(isPanelMode(drafting)).toBe(true);
    expect(isBandMode(drafting)).toBe(false);
    expect(standingTarget(drafting)).toBe("todo");
    expect(panelIsWorkedOn(drafting, "todo")).toBe(true);
    expect(panelIsWorkedOn(drafting, "file")).toBe(false);
  });
});
