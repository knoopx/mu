import { describe, expect, test } from "bun:test";
import { changesStatus, type ChangesStatusView } from "./panelStatus";

const view = (over: Partial<ChangesStatusView> = {}): ChangesStatusView => ({
  rows: [
    { change_id: "lwkqvtz4pwus", author: "knoopx" },
    { change_id: "xuxtywxwsupv", author: "knoopx" },
    { change_id: "suywnypuzmsz", author: "knoopx" },
  ],
  sel: 0,
  files: [1, 2, 3, 4],
  revsetLabel: "Stack",
  focus: "stack",
  ...over,
});

const words = (status: ReturnType<typeof changesStatus>): string[] =>
  (status.hints ?? []).map((hint) => hint.desc);

describe("the line under the change stack", () => {
  test("it counts the changes the revset answered, and names the revset by its word", () => {
    const status = changesStatus(view());
    expect(status.message).toContain("3 changes in Stack");

    expect(status.message).not.toContain("ancestors(@");
  });

  test("it names the change the cursor stands on, and the files it holds", () => {
    const status = changesStatus(view({ sel: 1 }));
    expect(status.message).toContain("xuxtywxwsupv".slice(0, 8));
    expect(status.message).toContain("4 files");
    expect(status.message).not.toContain("lwkqvtz4");
  });

  test("an empty stack still says what it holds", () => {
    const status = changesStatus(
      view({ rows: [], sel: 0, files: [], revsetLabel: "Conflicts" }),
    );
    expect(status.message).toContain("0 changes in Conflicts");
    expect(status.message).not.toContain("undefined");
  });

  test("a typed revset prints itself, since nothing has a word for it", () => {
    expect(
      changesStatus(view({ revsetLabel: "author(knoopx) & mine()" })).message,
    ).toContain("author(knoopx) & mine()");
  });

  test("the keys printed are the half the cursor stands on", () => {
    const stack = words(changesStatus(view()));
    const files = words(changesStatus(view({ focus: "files" })));

    expect(stack).toContain("revset");
    expect(stack).toContain("squash");

    expect(stack).not.toContain("select");
    expect(changesStatus(view()).message).not.toContain("selected");
    expect(files).toContain("discard");
    expect(files).toContain("split hunks");
    for (const word of ["revset", "squash", "revert", "describe"])
      expect(files).not.toContain(word);
    for (const word of ["discard", "split hunks"])
      expect(stack).not.toContain(word);
  });
});
