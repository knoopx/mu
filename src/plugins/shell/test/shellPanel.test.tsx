import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import {
  composerScene,
  hintWords,
  newSpy,
} from "../../../../test/stage/composer";
import {
  SHELL_LINES,
  stageShellHistory,
} from "../../../../test/fixtures/shellHistory";
import { pickMode } from "../../core/lib/composer/mode";
import { shellHistory } from "../lib/history";

afterEach(releaseAll);

const FOLDER = process.cwd();

const bandLine = (at: number): string => SHELL_LINES[at]!.command;

describe("the shell band", () => {
  test("Enter runs the line being typed, and the band steps aside for the log", async () => {
    stageShellHistory(FOLDER);
    const spy = newSpy();
    const typed = "jj diff --stat";

    const screen = await composerScene({
      mode: pickMode("shell", typed),
      spy,
    });

    expect(screen.says(typed)).toBe(true);
    expect(screen.says(bandLine(2))).toBe(true);
    expect(hintWords(screen)).toContain("Run");

    await screen.press("enter");

    // One call, one command line: what was typed, and nothing older.
    expect(spy.runs).toEqual([typed]);

    // The band closes on the run: the composer ends where it stood before the
    // band opened, and the chord opens the band again for the next line.
    expect(spy.modes.at(-1)).toEqual({ kind: "draft" });

    // And the line is kept, so the band can run it again later.
    expect(shellHistory.of(FOLDER)[0]?.command).toBe(typed);
  });

  test("the cursor walks to an older line, and Enter runs that one instead", async () => {
    stageShellHistory(FOLDER);
    const spy = newSpy();

    const screen = await composerScene({ mode: pickMode("shell", ""), spy });
    await screen.press("down");
    await screen.press("enter");

    expect(spy.runs).toEqual([bandLine(1)]);
  });

  test("the band counts its lines and prints the keys it takes", async () => {
    stageShellHistory(FOLDER);

    const screen = await composerScene({
      mode: pickMode("shell", ""),
      spy: newSpy(),
    });

    expect(
      screen.says(
        `${String(SHELL_LINES.length)} commands run from this folder`,
      ),
    ).toBe(true);

    const hints = hintWords(screen);
    expect(hints).toContain("Run");
    expect(hints).toContain("Drop");
    expect(hints).toContain("Close");
  });

  test("Delete hands the line under the cursor to the band's own writer", async () => {
    stageShellHistory(FOLDER);
    const spy = newSpy();

    const screen = await composerScene({ mode: pickMode("shell", ""), spy });

    await screen.press("delete");
    await screen.frame();

    expect(spy.deletes).toEqual([bandLine(0)]);
  });

  test("a band with nothing run yet says only the keys it takes", async () => {
    stageShellHistory(FOLDER);

    const screen = await composerScene({
      cwd: "/work/a-folder-nobody-ran-in",
      mode: pickMode("shell", ""),
      spy: newSpy(),
    });

    expect(screen.says("commands run from this folder")).toBe(false);
    expect(screen.says("No matches")).toBe(false);
    expect(screen.paintedMentions("Type a command line")).toBe(1);
    expect(screen.says(bandLine(0))).toBe(false);
  });
});
