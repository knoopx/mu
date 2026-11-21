/**
 * The shelf the skills band reads.
 *
 * The skills plugin builds one store for the window, on the state folder the
 * test bootstrap points at a scratch root. The fixture writes its pages through
 * that same store, so the band and the fixture read one shelf: the scene does
 * not depend on which test file loaded the plugin first, and a written page
 * carries the revisions the plugin's own writer made.
 */
import { SkillStore } from "../lib/store";
import type { SkillRow } from "../types";

const KEPT = "release-day";
const OTHER = "nightly-cleanup";

/** The rest of the shelf: pages other threads kept, each naming what it is read with. */
const SHELF: {
  name: string;
  description: string;
  line: string;
  reason: string;
  related: string[];
  byHuman: boolean;
}[] = [
  {
    name: "panel-row-budget",
    description: "how much room a panel asks for, and where that number lives",
    line: "One padding number, one row budget, charged for the slots it draws.",
    reason: "a hint bar drew over the last row in twelve panels",
    related: ["screens-from-fixtures"],
    byHuman: false,
  },
  {
    name: "screens-from-fixtures",
    description: "re-cut the README's pictures without touching a live window",
    line: "Run the screens test, read the picture, and refuse an empty state.",
    reason: "the README once shipped a panel with nothing in it",
    related: ["panel-row-budget", OTHER],
    byHuman: false,
  },
  {
    name: "ship-the-board",
    description: "the order the board work goes out in",
    line: "Lanes first, then the move, then the file the board came from.",
    reason: "the release decision is made against the board",
    related: [KEPT],
    byHuman: true,
  },
  {
    name: "theme-swatch-check",
    description: "prove an accent picker shows the accent of each row",
    line: "Read the colour off the row, never off the theme.",
    reason: "nine swatches once painted the current accent",
    related: ["panel-row-budget"],
    byHuman: false,
  },
  {
    name: "fixture-shelf",
    description: "keep a fixture's data in the fixture, not in the test",
    line: "The scene names the rows; the fixture holds them.",
    reason: "three tests were editing the same table by hand",
    related: ["screens-from-fixtures"],
    byHuman: true,
  },
];

/** A write made inside a thread reads as the model's; one outside it reads as yours. */
const THREAD = "the-panel-thread";
const OUTSIDE = "";

let built: SkillStore | null = null;

export const skillStub = (): SkillStore => {
  if (built === null) built = new SkillStore(() => []);
  return built;
};

/** Stands the two written pages up once, and hands back the shelf they sit on. */
export function skillBandRows(): SkillRow[] {
  const store = skillStub();

  if (store.find(KEPT) === null) {
    store.setSession(THREAD);
    store.write({
      name: KEPT,
      description: "the day the release goes out, step by step",
      body: ["# release-day", "", "Tag, then ship."].join("\n"),
      reason: "the order was asked for twice in one week",
      related: [OTHER],
    });

    store.setSession(OUTSIDE);
    store.write({
      name: KEPT,
      description: "the day the release goes out, step by step",
      body: ["# release-day", "", "Tag, then freeze."].join("\n"),
      reason: "a tag cut before the freeze shipped a broken build",
      related: [OTHER],
      overwrite: true,
      version: 1,
    });

    store.setSession(THREAD);
    store.write({
      name: KEPT,
      description: "the day the release goes out, step by step",
      body: ["# release-day", "", "Tag, then freeze, then ship."].join("\n"),
      reason: "the freeze is what makes the tag safe to ship",
      related: [OTHER],
      overwrite: true,
      version: 2,
    });
  }

  if (store.find(OTHER) === null) {
    store.setSession(OUTSIDE);
    store.write({
      name: OTHER,
      description: "what the nightly cleanup runs, and what it never touches",
      body: ["# nightly-cleanup", "", "Sweeps the scratch folder only."].join(
        "\n",
      ),
      reason: "a cleanup once deleted a working copy",
      related: [KEPT],
    });
  }

  for (const page of SHELF) {
    if (store.find(page.name) !== null) continue;
    store.setSession(page.byHuman ? OUTSIDE : THREAD);
    store.write({
      name: page.name,
      description: page.description,
      body: [`# ${page.name}`, "", page.line].join("\n"),
      reason: page.reason,
      related: page.related,
    });
  }

  store.setSession(THREAD);
  return store.shelf().rows;
}
