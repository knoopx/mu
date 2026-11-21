import { describe, expect, test } from "bun:test";
import {
  matchPanelKey,
  matchPanelKeyOf,
  runFileKey,
  runStackKey,
  type FileKeys,
  type ListKeys,
} from "./keymap";

describe("the change stack's keys", () => {
  test("ctrl+/ is the panel's own chord, and its only revset key", () => {
    const key = matchPanelKeyOf("changes", "stack", "/", { ctrl: true });
    expect(key?.id).toBe("revset");

    expect(key?.chord).toBe(true);

    expect(matchPanelKey("changes", "stack", "/", {})).toBe("");
  });

  test("ctrl+p is the push the hint line already promised", () => {
    expect(matchPanelKeyOf("changes", "stack", "p", { ctrl: true })).toEqual({
      id: "push",
      chord: true,
    });
  });

  test("a modified keystroke the panel never bound stays the window's", () => {
    expect(matchPanelKeyOf("changes", "stack", "k", { ctrl: true })).toBeNull();
    expect(matchPanelKeyOf("changes", "files", "e", { ctrl: true })).toBeNull();
  });

  test("a bare letter answers the half the cursor stands on", () => {
    expect(matchPanelKey("changes", "stack", "d", {})).toBe("describe");
    expect(matchPanelKey("changes", "files", "d", {})).toBe("");
  });

  test("the half's destruction answers the same key", () => {
    expect(matchPanelKey("changes", "stack", "delete", {})).toBe("drop");
    expect(matchPanelKey("changes", "files", "delete", {})).toBe("discard");
  });

  test("a shifted key is the panel's, and is no chord", () => {
    const key = matchPanelKeyOf("changes", "files", "pageup", { shift: true });
    expect(key?.id).toBe("scroll-up");
    expect(key?.chord).toBe(false);
  });
});

describe("the first and last row of the half the cursor stands on", () => {
  const walked: string[] = [];

  const stackKeys = (): ListKeys => ({
    actionsOpen: true,
    canFocusFiles: true,
    nav: () => walked.push("stack nav"),
    focusFiles: () => walked.push("to files"),
    first: () => walked.push("first change"),
    last: () => walked.push("last change"),
    run: () => false,
  });

  const fileKeys = (): FileKeys => ({
    actionsOpen: true,
    nav: () => walked.push("file nav"),
    focusStack: () => walked.push("to stack"),
    scroll: () => walked.push("scroll diff"),
    first: () => walked.push("first file"),
    last: () => walked.push("last file"),
    pick: () => false,
    run: () => false,
  });

  test("both halves bind the keys, so the panel runs what it matched", () => {
    expect(matchPanelKey("changes", "stack", "home", {})).toBe("home");

    expect(matchPanelKey("changes", "files", "end", {})).toBe("end");

    expect(matchPanelKey("oplog", "files", "home", {})).toBe("home");
  });

  test("the files half jumps its own list, and keeps the key", () => {
    walked.length = 0;

    // Handing the key back would let the band move a list the wide panel never
    // reads, which is what left `home` and `end` doing nothing there.
    expect(runFileKey("home", fileKeys())).toBe(true);
    expect(runFileKey("end", fileKeys())).toBe(true);

    expect(walked).toEqual(["first file", "last file"]);
  });

  test("the stack half answers the same keys with its own ends", () => {
    walked.length = 0;

    expect(runStackKey("home", stackKeys())).toBe(true);
    expect(runStackKey("end", stackKeys())).toBe(true);

    expect(walked).toEqual(["first change", "last change"]);
  });

  test("a key neither half knows stays the window's", () => {
    walked.length = 0;

    expect(runFileKey("page-down", fileKeys())).toBe(true);
    expect(runFileKey("m", fileKeys())).toBe(false);
    expect(runStackKey("m", stackKeys())).toBe(false);

    expect(walked).toEqual(["file nav"]);
  });
});
