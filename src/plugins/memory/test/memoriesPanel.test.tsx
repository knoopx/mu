import { afterEach, describe, expect, test, vi } from "vitest";

import { holdMemoryRows, memoryStub } from "../../../../test/fixtures/memories";

// The panel reads the store singleton, so this file hands it its own: the stub
// stands for this file alone, and the next file gets the real store back.
vi.mock("../lib/store", async (importOriginal) => {
  const real = await importOriginal<typeof import("../lib/store")>();
  const { memoryStub } = await import("../../../../test/fixtures/memories");
  return { ...real, memoryStore: memoryStub };
});
import { releaseAll, type Screen } from "../../../../test/harness";
import { pickMode } from "../../core/lib/composer/mode";
import type { Plate } from "../../../../test/stage/log";

const { composerScene, hintWords, newSpy } = await import(
  "../../../../test/stage/composer"
);
const { plates, platesAround } = await import("../../../../test/stage/log");

afterEach(releaseAll);

const chipsOnRow = (screen: Screen, name: string, beforeX: number): Plate[] => {
  const row = screen.ink(name);
  return plates(screen).filter(
    (plate) =>
      Math.abs(plate.y - row.y) <= 6 &&
      plate.x > row.x &&
      plate.x < beforeX &&
      plate.width <= 80 &&
      plate.height <= 24,
  );
};

const listAgeColumn = (screen: Screen): number =>
  Math.min(...screen.inkOf("now").map((age) => age.x));

const topmostVersionRow = (screen: Screen): string => {
  const rows = screen.renderer
    .getAllText()
    .filter((line) => /^v\d+ · [a-z]/.test(line))
    .flatMap((line) => screen.inkOf(line).map((ink) => ({ line, y: ink.y })))
    .sort((a, b) => a.y - b.y);
  return rows[0]?.line ?? "";
};

const topmost = (screen: Screen, needles: readonly string[]): string => {
  const tops = needles
    .map((needle) => ({
      needle,
      y: screen.inkOf(needle)[0]?.y ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.y - b.y);
  return tops[0]!.needle;
};

const rowFillUnder = (screen: Screen, needle: string): string =>
  String(platesAround(screen, needle)[0]?.element.style.backgroundColor ?? "");

describe("the memories panel", () => {
  const memoryPanel = async (spy = newSpy()) => {
    holdMemoryRows();
    return {
      screen: await composerScene({ mode: pickMode("memories", ""), spy }),
      spy,
    };
  };

  test("a record is one line, and the line under the list counts the store", async () => {
    const { screen } = await memoryPanel();

    expect(screen.says("deploy-freeze")).toBe(true);
    expect(screen.says("run-book")).toBe(true);

    expect(screen.countOf("this project")).toBe(0);

    // Nothing in the list says who wrote a record or whether anyone stood
    // behind it: the words are not in the store to print.
    for (const words of [
      "confirmed",
      "stood behind",
      "yours",
      "the agent",
      "agent",
    ])
      expect(screen.says(words)).toBe(false);

    expect(screen.says("memories in the store")).toBe(true);
    expect(hintWords(screen)).toEqual(expect.arrayContaining(["Forget"]));
    expect(hintWords(screen).join(" ")).not.toContain("Vouch");
  });

  test("the figures of every record stand in one column, and the page beside the list gets the room", async () => {
    const { screen } = await memoryPanel();

    // A panel row answers a click and nothing else, so its plate is found by the
    // plate itself: a clickable div that stands as a row, not by any hover it wears.
    const rows = screen
      .every("div")
      .filter(
        (element) =>
          element.events.has("click") &&
          element.style.cursor === "pointer" &&
          element.style.flexShrink === 0,
      )
      .map((element) => screen.boundsOf(element)!)
      .filter((box) => box !== null && box.width > 0);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    const listX = Math.min(...rows.map((box) => box.x));
    const list = rows
      .filter((box) => box.x === listX)
      .reduce((widest, box) => (box.width > widest.width ? box : widest));
    const listEdge = list.x + list.width;
    const pane = rows
      .filter((box) => box.x > listEdge)
      .reduce((left, box) => (box.x < left.x ? box : left));

    const ages = screen.inkOf("now").filter((age) => age.x < listEdge);
    expect(ages).toHaveLength(2);
    expect(Math.abs(ages[0]!.x - ages[1]!.x)).toBeLessThanOrEqual(1);

    expect(Math.abs(ages[0]!.y - ages[1]!.y)).toBeGreaterThan(4);

    expect(screen.inkOf("now").some((age) => age.x > listEdge)).toBe(true);

    // The run stands flush to the column's right edge: a record with a ties
    // figure and a record without one end at the same x, so the ages read as a
    // column even though their left edges differ.
    const ends = ages.map((age) => Math.round(age.x + age.width));
    for (const end of ends)
      expect(Math.abs(end - ends[0]!)).toBeLessThanOrEqual(1);

    const ties = screen.inkOf("2").filter((mark) => mark.x < listEdge);
    expect(ties.length).toBeGreaterThanOrEqual(1);
    expect(ties[0]!.x).toBeLessThan(ages[0]!.x);
    expect(chipsOnRow(screen, "run-book", ages[0]!.x)).toHaveLength(0);

    expect(
      screen.paintedMentions("how this repository is run"),
    ).toBeGreaterThan(0);
    expect(screen.paintedMentions("bun run dev")).toBeGreaterThan(0);

    const standing = memoryStub.revisions("run-book").length;
    expect(
      screen.paintedMentions(
        `v${String(standing)} of ${String(standing)} · as it stands`,
      ),
    ).toBeGreaterThan(0);
    expect(screen.paintedMentions("as it stood")).toBe(0);

    expect(pane.x).toBeGreaterThan(listEdge);
    expect(pane.x - listEdge).toBeLessThanOrEqual(60);
    expect(pane.width).toBeGreaterThan(list.width);
  });

  test("Tab walks the record's versions, and the page turns with the cursor", async () => {
    holdMemoryRows();
    const screen = await composerScene({ mode: pickMode("memories", "") });

    const versions = memoryStub.revisions("run-book").length;
    expect(versions).toBeGreaterThanOrEqual(2);
    expect(
      screen.paintedMentions(
        `v${String(versions)} of ${String(versions)} · as it stands`,
      ),
    ).toBeGreaterThan(0);

    expect(hintWords(screen).join(" ").toLowerCase()).toContain("versions");

    await screen.press("tab");
    await screen.frame();
    expect(hintWords(screen).join(" ").toLowerCase()).toContain("records");

    const stood = memoryStub.revisions("run-book")[1];
    await screen.press("down");
    await screen.frame();
    expect(
      screen.paintedMentions(
        `v${String(stood?.version)} of ${String(versions)} · as it stood · live is v${String(versions)}`,
      ),
    ).toBeGreaterThan(0);

    expect(
      screen.paintedMentions("how this repository is run"),
    ).toBeGreaterThan(0);

    await screen.press("tab");
    await screen.frame();
    expect(hintWords(screen).join(" ").toLowerCase()).toContain("versions");
  }, 20_000);

  test("one row in the band wears the keyboard's plate, and Tab moves it to the other half", async () => {
    holdMemoryRows();
    const screen = await composerScene({ mode: pickMode("memories", "") });

    const record = topmost(screen, ["deploy-freeze", "run-book"]);

    const version = topmostVersionRow(screen);

    const recordPlate = rowFillUnder(screen, record);
    const versionPlate = rowFillUnder(screen, version);

    expect(recordPlate).not.toBe(versionPlate);
    expect(recordPlate).not.toBe("");
    expect(versionPlate).not.toBe("");

    await screen.press("tab");
    await screen.frame();

    expect(rowFillUnder(screen, version)).toBe(recordPlate);
    expect(rowFillUnder(screen, record)).not.toBe(recordPlate);
    expect(rowFillUnder(screen, record)).not.toBe("");
  }, 20_000);

  test("Enter takes the record under the cursor into its versions, and the list keeps its place", async () => {
    const { screen, spy } = await memoryPanel();

    await screen.press("down");
    await screen.press("enter");
    await screen.frame();

    const picked = spy.picks.at(-1)?.key ?? "";
    expect(memoryStub.get(picked, "all", false)).not.toBeNull();
    expect(spy.modes.at(-1)?.kind).toBe("pick");

    const concepts = memoryStub.list("all", 10).concepts;
    const ageColumn = listAgeColumn(screen);
    for (const concept of concepts) {
      expect(chipsOnRow(screen, concept.name, ageColumn)).toHaveLength(0);
    }
  });
});
