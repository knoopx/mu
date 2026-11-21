import { fakeDisk } from "../../../../test/disk";
import { afterEach, describe, expect, test } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { releaseAll, type Screen } from "../../../../test/harness";
import { pickMode } from "../../core/lib/composer/mode";

const { composerScene, hintWords, newSpy } = await import(
  "../../../../test/stage/composer"
);

afterEach(releaseAll);

const LIST = [
  "# TODO",
  "",
  "## The window",
  "",
  "- Invert the session tree on Y",
  "- Show a jump to the latest message",
  "",
  "## Guardrails",
  "",
  "- A rule can ask instead of block",
  "",
].join("\n");

const folderWith = (text: string): string => {
  const at = fakeDisk.folder("mu-todo-panel");
  writeFileSync(join(at, "TODO.md"), text);
  return at;
};

const emptyFolder = (): string => fakeDisk.folder("mu-todo-none");

const opened = async (
  cwd: string,
  query = "",
  spy = newSpy(),
): Promise<{ screen: Screen; spy: typeof spy }> => {
  const screen = await composerScene({
    mode: pickMode("todo", query),
    cwd,
    spy,
  });
  // The list is read from the file, so the first frames hold an empty panel.
  await screen.frame();
  await screen.frame();
  return { screen, spy };
};

const statusLine = (screen: Screen): string => hintWords(screen).join(" ");

describe("the todos panel", () => {
  test("the list is one row per todo line, and the status line counts the file", async () => {
    const { screen } = await opened(folderWith(LIST));

    expect(screen.says("Invert the session tree on Y")).toBe(true);
    expect(screen.says("Show a jump to the latest message")).toBe(true);
    expect(screen.says("A rule can ask instead of block")).toBe(true);

    expect(statusLine(screen)).toContain("3 todos in");

    // The list is the whole panel: the file's own prose and headings are not
    // echoed beside the rows, and no line numbers are drawn.
    expect(screen.countOf("# TODO")).toBe(0);
    expect(screen.says("## The window")).toBe(false);
    expect(screen.says("## Guardrails")).toBe(false);
  });

  test("the panel states its own keys: new todo, work on, drop", async () => {
    const { screen } = await opened(folderWith(LIST));
    const hints = hintWords(screen).join(" ");

    expect(hints).toContain("New todo");
    expect(hints).toContain("Work on");
    expect(hints).toContain("Drop");
  });

  test("ctrl+n stands a draft composer of its own, and the list steps aside", async () => {
    const at = folderWith(LIST);
    const { screen, spy } = await opened(at);

    expect(screen.says("the new todo")).toBe(false);

    await screen.press("ctrl-n");
    await screen.frame();

    // A composer of its own, the shape the root composer has: an empty line that
    // says what it holds, and a status row under it saying what Enter does.
    expect(spy.modes.at(-1)).toMatchObject({
      kind: "compose",
      target: "todo",
      query: "",
    });
    expect(screen.says("the new todo")).toBe(true);
    expect(statusLine(screen)).toContain("type the todo · Enter writes it");
    expect(hintWords(screen).join(" ")).toContain("Write the line");

    // It is not the list band wearing a draft row: the rows are out of the way.
    expect(screen.says("Invert the session tree on Y")).toBe(false);
    expect(screen.says("new line")).toBe(false);

    // The press stands the composer and writes nothing itself.
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(LIST);
  });

  test("the words typed are the line's own, and Enter writes them into the file", async () => {
    const at = folderWith(LIST);
    const { screen, spy } = await opened(at);

    await screen.press("ctrl-n");
    await screen.press("s h o w space t h e space p l a n");
    await screen.frame();

    expect(screen.says("show the plan")).toBe(true);
    // The line is the draft's, not a filter: the list stayed out of the way.
    expect(hintWords(screen).join(" ")).toContain("Write the line");

    await screen.press("enter");
    await screen.frame();
    await screen.frame();

    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(
      `${LIST}- show the plan\n`,
    );
    expect(spy.notices.join(" ")).toContain("todo written");

    // The written line steps back to the list it came out of.
    expect(spy.modes.at(-1)).toMatchObject({ kind: "pick", target: "todo" });
    await screen.frame();
    expect(screen.says("Invert the session tree on Y")).toBe(true);
  });

  test("a second ctrl+n stands a new line, and the words the line held go", async () => {
    const at = folderWith(LIST);
    const { screen } = await opened(at);

    await screen.press("ctrl-n");
    await screen.press("h a l f space a space thought");
    await screen.frame();

    expect(screen.says("half a thought")).toBe(true);

    await screen.press("ctrl-n");
    await screen.frame();

    expect(screen.says("half a thought")).toBe(false);
    expect(statusLine(screen)).toContain("type the todo · Enter writes it");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(LIST);
  });

  test("Escape leaves the line where it stands and brings the list back", async () => {
    const at = folderWith(LIST);
    const { screen } = await opened(at);

    await screen.press("ctrl-n");
    await screen.press("h a l f space a space thought");
    await screen.frame();

    await screen.press("escape");
    await screen.frame();

    expect(screen.says("Invert the session tree on Y")).toBe(true);
    expect(statusLine(screen)).toContain("3 todos in");
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(LIST);
  });

  test("a line that is no todo is refused, and the draft keeps its words", async () => {
    const at = folderWith(LIST);
    const { screen, spy } = await opened(at);

    await screen.press("ctrl-n");
    await screen.press("-");
    await screen.frame();

    await screen.press("enter");
    await screen.frame();
    await screen.frame();

    expect(spy.notices.join(" ")).not.toBe("");
    expect(spy.modes.at(-1)).toMatchObject({ kind: "compose", query: "-" });
    expect(readFileSync(join(at, "TODO.md"), "utf8")).toBe(LIST);
  });

  test("Delete answers the row under the cursor, with its own chip", async () => {
    const at = folderWith(LIST);
    const { screen, spy } = await opened(at);

    await screen.press("delete");
    await screen.frame();

    // The row under the cursor is the first todo, and its key is the line the
    // file holds it at, counted from zero.
    expect(spy.deletes).toEqual(["4"]);
    expect(hintWords(screen).join(" ")).toContain("Drop");
    expect(at).toBeDefined();
  });

  test("a folder with no list says so, and points at the key that writes one", async () => {
    const { screen } = await opened(emptyFolder());

    expect(statusLine(screen)).toContain("is not in this folder yet");
    expect(screen.says("ctrl+n writes the first line")).toBe(true);
  });

  test("an annotation line is a row too, and the row states its kind", async () => {
    const { screen } = await opened(
      folderWith(
        "# TODO\n\n- one plain todo\nFIX: the panel jumps to the end\n",
      ),
    );

    expect(screen.says("the panel jumps to the end")).toBe(true);
    // The row says which kind of todo the file's annotation marks.
    expect(screen.says("fix")).toBe(true);
    expect(statusLine(screen)).toContain("2 todos in");
  });

  test("the words typed filter the list, and the count says what matched", async () => {
    const { screen } = await opened(folderWith(LIST), "ask");

    expect(screen.says("A rule can ask instead of block")).toBe(true);
    expect(screen.says("Invert the session tree on Y")).toBe(false);
    expect(statusLine(screen)).toContain("1 of 3 todos");
  });
});
