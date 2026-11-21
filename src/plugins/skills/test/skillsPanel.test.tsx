import { afterEach, describe, expect, test } from "bun:test";

import { skillBandRows, skillStub } from "./skills";
import { releaseAll, type Screen } from "../../../../test/harness";
import { pickMode } from "../../core/lib/composer/mode";

const { composerScene, hintWords, newSpy } = await import(
  "../../../../test/stage/composer"
);
const { platesAround } = await import("../../../../test/stage/log");

afterEach(releaseAll);

const KEPT = "release-day";
const OTHER = "nightly-cleanup";

const topmostVersionRow = (screen: Screen): string => {
  const rows = screen.renderer
    .getAllText()
    .filter((line) => /^v\d+ · [a-z]/.test(line))
    .flatMap((line) => screen.inkOf(line).map((ink) => ({ line, y: ink.y })))
    .sort((a, b) => a.y - b.y);
  return rows[0]?.line ?? "";
};

const rowFillUnder = (screen: Screen, needle: string): string =>
  String(platesAround(screen, needle)[0]?.element.style.backgroundColor ?? "");

const keyWords = (screen: Screen): string =>
  hintWords(screen).join(" ").toLowerCase();

const keptBand = async (): Promise<Screen> => {
  skillBandRows();
  return composerScene({ mode: pickMode("skills", KEPT) });
};

const shelfBand = async (): Promise<{
  screen: Screen;
  spy: ReturnType<typeof newSpy>;
}> => {
  skillBandRows();
  const spy = newSpy();
  return {
    screen: await composerScene({ mode: pickMode("skills", KEPT), spy }),
    spy,
  };
};

describe("the skills band", () => {
  test("the shelf lists a page per row, and a kept one carries its past beside it", async () => {
    const screen = await keptBand();

    const versions = skillStub().revisionsOf(KEPT).revisions.length;
    expect(versions).toBe(3);
    expect(
      screen.paintedMentions(
        `v${String(versions)} of ${String(versions)} · as it stands`,
      ),
    ).toBeGreaterThan(0);

    expect(screen.says("v3 · replaced")).toBe(true);
    expect(screen.says("v1 · kept")).toBe(true);
    expect(screen.says("you")).toBe(true);
    expect(screen.says("the model")).toBe(true);

    expect(screen.says("Tag, then freeze, then ship.")).toBe(true);

    expect(keyWords(screen)).toContain("versions");
  }, 20_000);

  test("Tab walks the page's versions, and the page turns with the cursor", async () => {
    const screen = await keptBand();

    await screen.press("tab");
    await screen.frame();
    expect(keyWords(screen)).toContain("pages");

    await screen.press("down");
    await screen.frame();
    expect(
      screen.paintedMentions("v2 of 3 · as it stood · live is v3"),
    ).toBeGreaterThan(0);

    expect(screen.says("Tag, then freeze.")).toBe(true);
    expect(screen.says("Tag, then freeze, then ship.")).toBe(false);
    expect(screen.says("Tag, then ship.")).toBe(false);

    expect(screen.says(KEPT)).toBe(true);

    await screen.press("tab");
    await screen.frame();
    expect(keyWords(screen)).toContain("versions");
  }, 20_000);

  test("one row in the band wears the keyboard's plate, and Tab moves it to the other half", async () => {
    const screen = await keptBand();

    const page = KEPT;
    const version = topmostVersionRow(screen);
    expect(version).not.toBe("");

    const pagePlate = rowFillUnder(screen, page);
    const versionPlate = rowFillUnder(screen, version);

    expect(pagePlate).not.toBe(versionPlate);
    expect(pagePlate).not.toBe("");
    expect(versionPlate).not.toBe("");

    await screen.press("tab");
    await screen.frame();

    expect(rowFillUnder(screen, version)).toBe(pagePlate);
    expect(rowFillUnder(screen, page)).not.toBe(pagePlate);
    expect(rowFillUnder(screen, page)).not.toBe("");
  }, 20_000);

  test("a page this build ships has no writes of its own, so the band stays one list over it", async () => {
    const kept = skillBandRows();
    const screen = await composerScene({ mode: pickMode("skills", "") });

    // The band's own status line counts the pages the build ships, so the walk
    // below names no plugin and no page: the shipped ones stand at the head of
    // the shelf, in whatever order the plugins registered.
    const paintedBy = (): string => screen.renderer.getAllText().join("\n");

    const shipped = Number(
      /(\d+) shipped by plugins/.exec(paintedBy())?.[1] ?? "0",
    );
    expect(shipped).toBeGreaterThan(0);
    expect(kept.length).toBeGreaterThan(0);

    await screen.press("home");
    await screen.frame();

    // None of the shipped pages has a past: no window wrote one, so there is no
    // version list to walk, and the band stays a single list over each of them.
    for (let step = 0; step < shipped; step += 1) {
      const painted = paintedBy();

      // No second half is offered, no version list stands, and the page states
      // no reason for a write, because no window made one.
      expect(painted).not.toMatch(/^versions$/im);
      expect(painted).not.toMatch(/^v\d+ of \d+/m);
      expect(painted).not.toContain("kept because:");

      await screen.press("down");
      await screen.frame();
    }

    // The first page a session kept does carry its past, and its reason, beside it.
    const painted = paintedBy();
    expect(painted).toMatch(/^versions$/im);
    expect(painted).toContain("kept because:");
    expect(kept.some((row) => painted.includes(row.name))).toBe(true);
  }, 20_000);

  test("Delete hands the page under the cursor to the shelf's own writer, under the word Drop", async () => {
    const { screen, spy } = await shelfBand();

    expect(keyWords(screen)).toContain("drop");

    await screen.press("delete");
    await screen.frame();

    expect(spy.deletes).toHaveLength(1);
    expect(spy.deletes[0]).toBe(KEPT);
    expect(spy.deletes).not.toContain(OTHER);
  }, 20_000);
});
