import { afterEach, describe, expect, test } from "vitest";
import { TYPE } from "adwaita-gpuix";
import {
  inkColorOf,
  inkSizeOf,
  releaseAll,
  type Ink,
  type Screen,
} from "../../../../test/harness";
import {
  INSET,
  logRow,
  logScene,
  plates,
  platesAround,
  textColumn,
} from "../../../../test/stage/log";
import { STAGE_SOURCE } from "../../../../test/fixtures/stage";
import { STAGE_REPO } from "../../../../test/fixtures/repo";
import type { ProjectSource } from "../../core/components/ProjectSource";
import { BASH_COMMAND } from "../../core/lib/lenses/budgets";
import {
  HAIRLINE,
  MARK_LABEL_GAP,
  ROW_HEIGHT,
  ROW_LEAD,
} from "../../core/lib/ui/tokens";
import {
  toolCallFixture,
  type ToolFixture,
} from "../../../../test/fixtures/tool";

const call = (
  id: string,
  command: string,
  output: string,
  status: ToolFixture["status"] = "ok",
) => toolCallFixture(id, BASH_COMMAND, { command }, status, output);

/** The style a drawn word wears, walking up from the run the renderer reported
 *  to the element that set it. */
const faceOf = (screen: Screen, needle: string, key: string): string => {
  let at: number | null = screen.ink(needle).element.id;
  for (let steps = 0; at !== null && steps < 8; steps += 1) {
    const element = screen.renderer.getElement(at);
    if (element === undefined) break;
    const worn = (element.style as Record<string, unknown>)[key];
    if (typeof worn === "string" && worn !== "") return worn;
    at = element.parentId;
  }
  return "";
};

const LISTING = [
  "total 4",
  "drwxr-xr-x 1 dana users  26 sep 13 03:54 .",
  "-rw-r--r-- 1 dana users 122 sep 13 03:54 subtasks.json",
  "-rw-r--r-- 1 dana users 512 sep 13 03:54 plan.json",
].join("\n");

const DIST = [
  "total 28",
  "drwxr-xr-x 1 dana users    22 nov 15 07:39 assets",
  "drwxr-xr-x 1 dana users    34 nov 15 07:39 build",
  "-rwxr-xr-x 1 dana users 18464 nov 15 07:39 mu.bin",
  "-rw-r--r-- 1 dana users  9216 nov 16 09:12 symbols.map",
  "---------- 1 dana users    12 nov 16 09:12 secret.txt",
].join("\n");

const SUMMARY = [
  " Test Files  1 failed | 7 passed (8)",
  "      Tests  3 failed | 44 passed (47)",
  "   Start at  11:53:54",
  "   Duration  2.66s",
].join("\n");

const RUN = [
  " RUN  v4.1.11 /home/dana/checkout",
  "",
  " \u276f src/engine.test.ts (14 tests | 2 failed) 412ms",
  "     \u00d7 reads the surest candidate 388ms",
  "     \u00d7 keeps the note off the lines 12ms",
  " \u2713 src/segment.test.ts (7 tests) 31ms",
  "",
  "\u23af\u23af\u23af\u23af\u23af\u23af\u23af Failed Tests 1 \u23af\u23af\u23af\u23af\u23af\u23af\u23af",
  "",
  " FAIL  src/engine.test.ts \u203a reads the surest candidate",
  "AssertionError: expected 0 to be 3",
  "",
  "- Expected  3",
  "+ Received  0",
  "",
  " \u276f bestReading src/engine.ts:188:41",
  "",
  " Test Files  1 failed | 1 passed (2)",
  "      Tests  1 failed | 20 passed (21)",
  "   Duration  4.21s",
].join("\n");

const CUT_RUN = [
  '256 |     const screen = await logRow(call("c-ps", "ps aux | head -4", PS));',
  "257 | ",
  '258 |     expect(screen.codeMentions("%CPU")).toBeGreaterThan(0);',
  "259 | ",
  '260 |     expect(screen.says("table \u00b7 3 rows \u00b7 11 columns")).toBe(true);',
  "                                                             ^",
  "error: expect(received).toBe(expected)",
  "",
  "Expected: true",
  "Received: false",
  "",
  "      at <anonymous> (/home/dana/work/mu/test/ui/lensRows.test.tsx:260:56)",
  "(fail) a call a lens read > a table keeps its columns aligned, which is why it is set in mono [80.13ms]",
  "--",
  "311 |     expect(",
  '312 |       screen.says("ps aux \u00b7 table \u00b7 40 rows \u00b7 6 columns \u00b7 10 not shown"),',
  "313 |     ).toBe(true);",
  "            ^",
  "error: expect(received).toBe(expected)",
  "",
  "Expected: true",
  "Received: false",
  "      at <anonymous> (/home/dana/work/mu/test/ui/lensRows.test.tsx:313:7)",
  "(fail) a call a lens read > a table longer than the grid says how much fell off [119.52ms]",
].join("\n");

const PS = [
  "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND",
  "root           1  0.0  0.0  21400 11088 ?        Ss   nov09   1:10 /run/current-system/systemd",
  "dana   1184489 21.5  2.5 14328856 1696852 ?      Sl   21:53  27:08 /nix/store/firefox",
  "dana    396463  0.0  0.0 220652  3172 pts/4    S+   nov12   0:00 bash",
].join("\n");

const CHANGES = [
  "commit        change        message                                                           status",
  "aa85e8fdc7e7  vkoxwqlrnpvw  feat(music): draw sleeves on release-group cards and track rows   ok",
  "c37742472b1f  9wqtrkpnvzx   feat(markets): show the last prices read on a Markets pane board  ok",
  "fac17747de03  kp4zvnrm0qw   feat(codemode): draw the picture a script showed in its log row   ok",
].join("\n");

const PATCH = [
  "diff --git a/src/a.ts b/src/a.ts",
  "index 1111111..2222222 100644",
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  "@@ -1,3 +1,3 @@",
  " export const x = 1;",
  "-const y = 2;",
  "+const y = 3;",
].join("\n");

const NUMSTAT = [
  "23\t43\tsrc/plugins/vcs/hooks/useChangesActions.ts",
  "2\t1\tsrc/plugins/vcs/lib/keymap.ts",
].join("\n");

const FIND = [
  "src/plugins/lenses/lib/engine.test.ts",
  "src/plugins/lenses/lib/lenses/stat.test.ts",
  "src/plugins/lenses/lib/lenses/listing.test.ts",
].join("\n");

const STAT = [
  "src/plugins/vcs/hooks/useChangesActions.ts   | 66 ++++++++----------------------",
  "src/plugins/vcs/lib/keymap.ts                |  1 -",
  "docs/screens/plugins.png                     | (binary) -10 bytes",
  "3 files changed, 8 insertions(+), 60 deletions(-)",
].join("\n");

const JJ = [
  "Modified regular file src/plugins/vcs/lib/keymap.ts:",
  "   1    1: /**",
  "   2     :  * the keys the panel takes",
  "        2:  * the keys the panel and its files take",
  "   3    3:  */",
].join("\n");

const rowDivs = (screen: Awaited<ReturnType<typeof logRow>>) =>
  screen
    .every("div")
    .filter((element) => typeof element.style.borderTopWidth === "number");

/** The grid's own rows: the band divs that divide one row of cells from the next.
 *  The header band wears a top margin and stands above the grid; a row carries no
 *  margin of its own, so that is what keeps the header out of this list. */
const gridRows = (screen: Awaited<ReturnType<typeof logRow>>) =>
  screen
    .every("div")
    .filter(
      (element) =>
        typeof element.style.borderBottomWidth === "number" &&
        element.style.marginTop === undefined,
    );

const bands = (screen: Awaited<ReturnType<typeof logRow>>) =>
  plates(screen).filter(
    (plate) => Number(plate.element.style.borderRadius ?? 0) < 100,
  );

const fills = (screen: Awaited<ReturnType<typeof logRow>>) =>
  screen
    .every("div")
    .filter(
      (element) =>
        typeof element.style.backgroundColor === "string" &&
        element.style.backgroundColor !== "transparent" &&
        element.style.borderRadius === undefined,
    )
    .map((element) => ({ element, bounds: screen.boundsOf(element) }));

const oneEnd = (rows: Ink[]): void => {
  expect(rows.length).toBeGreaterThan(1);
  const ends = new Set(rows.map((row) => Math.round(row.x + row.width)));
  expect(ends.size).toBe(1);
};

const hairlines = (screen: Awaited<ReturnType<typeof logRow>>) =>
  screen
    .every("div")
    .filter(
      (element) =>
        element.style.height === HAIRLINE &&
        typeof element.style.backgroundColor === "string" &&
        element.style.backgroundColor !== "transparent",
    )
    .map((element) => ({ element, bounds: screen.boundsOf(element)! }));

const entryMark = (
  screen: Awaited<ReturnType<typeof logRow>>,
  name: string,
) => {
  const line = screen.ink(name);
  return screen
    .every("img")
    .map((element) => screen.boundsOf(element))
    .filter(
      (bounds) =>
        bounds !== null &&
        Math.abs(bounds.y - (line.y + line.height / 2)) <= 6 &&
        bounds.x < line.x,
    )
    .sort((a, b) => (a?.x ?? 0) - (b?.x ?? 0))
    .at(-1)!;
};

const hairlinesOn = (
  screen: Awaited<ReturnType<typeof logRow>>,
  needle: string,
) => {
  const found = screen.inkOf(needle);
  const line = found.find((entry) => entry.text === needle) ?? found[0];
  if (line === undefined) throw new Error(`nothing on screen says "${needle}"`);
  return screen
    .every("div")
    .filter((element) => {
      const bounds = screen.boundsOf(element);
      return (
        bounds !== null &&
        bounds.height === 1 &&
        typeof element.style.backgroundColor === "string" &&
        Math.abs(bounds.y - (line.y + line.height / 2)) <= 6
      );
    })
    .map((element) => screen.boundsOf(element)!);
};

afterEach(releaseAll);

describe("a call a lens read", () => {
  test("it states what it read and leaves the raw lines out", async () => {
    const screen = await logRow(call("c-ls", "ls -la state/", LISTING));

    expect(screen.says("3 entries · 1 dir · 634 B")).toBe(true);
    expect(screen.says("subtasks.json")).toBe(true);

    expect(screen.says("drwxr-xr-x")).toBe(false);
    expect(screen.says("dana users")).toBe(false);
    expect(screen.says("sep 13 03:54")).toBe(true);
    expect(screen.says("total 4")).toBe(false);
  });

  test("a listing is the log's own folder listing: one line each, figures in columns", async () => {
    const screen = await logRow(call("c-ls-tree", "ls -la dist/", DIST));

    const names = [
      "assets",
      "build",
      "mu.bin",
      "symbols.map",
      "secret.txt",
    ].map((name) => screen.ink(name));
    const steps = names
      .slice(1)
      .map((name, index) => name.y - (names[index]?.y ?? name.y));
    expect(new Set(steps).size).toBe(1);
    const step = steps[0] ?? 0;
    expect(step).toBeGreaterThan(0);

    expect(step).toBeLessThan(ROW_HEIGHT);
    for (const name of names) expect(step).toBeGreaterThan(name.height);

    expect(new Set(names.map((name) => name.x)).size).toBe(1);

    const mark = entryMark(screen, "mu.bin");
    expect(mark).not.toBeNull();
    expect(screen.ink("mu.bin").x - ((mark?.x ?? 0) + (mark?.width ?? 0))).toBe(
      MARK_LABEL_GAP,
    );

    const painted = screen.painted();
    expect(painted.indexOf("assets")).toBeLessThan(painted.indexOf("mu.bin"));
    expect(painted.indexOf("build")).toBeLessThan(
      painted.indexOf("symbols.map"),
    );

    oneEnd([screen.ink("18 KB"), screen.ink("9 KB")]);
    oneEnd(screen.inkOf("nov 15 07:39"));

    expect(screen.mentions("22")).toBe(0);

    const sizeEnd = Math.max(
      ...screen.inkOf("18 KB").map((figure) => figure.x + figure.width),
    );
    const dateStart = Math.min(
      ...screen.inkOf("nov 15 07:39").map((figure) => figure.x),
    );
    expect(sizeEnd).toBeLessThanOrEqual(dateStart);

    const program = screen.ink("mu.bin");
    const plain = screen.ink("symbols.map");
    const refused = screen.ink("secret.txt");
    const folder = screen.ink("build");
    expect(inkColorOf(screen, program)).not.toBe(inkColorOf(screen, plain));
    expect(inkColorOf(screen, refused)).not.toBe(inkColorOf(screen, plain));
    expect(inkColorOf(screen, refused)).not.toBe(inkColorOf(screen, program));
    expect(inkColorOf(screen, folder)).toBe(inkColorOf(screen, plain));
  });

  test("it stands in one plate, the same band the answer's text used to fill", async () => {
    const screen = await logRow(call("c-ls-plate", "ls -la state/", LISTING));

    expect(platesAround(screen, "subtasks.json").length).toBe(1);

    expect(
      screen.says("ls -la state/ \u00b7 3 entries \u00b7 1 dir \u00b7 634 B"),
    ).toBe(true);
    expect(platesAround(screen, "3 entries")).toEqual([]);
  });

  test("its ink stands in the log's one text column", async () => {
    const screen = await logRow(call("c-ls-column", "ls -la state/", LISTING));

    expect(textColumn(screen)).toBe(INSET);
    expect(screen.mentions("subtasks.json")).toBe(1);
  });

  test("a rule the answer printed between two programs is drawn as a rule", async () => {
    const divided = [
      ...LISTING.split("\n"),
      "=== the run ===",
      ...SUMMARY.split("\n"),
    ].join("\n");

    const screen = await logRow(
      call(
        "c-rule",
        "ls -la state/; cat state/RUN_NOTE; bun vitest run",
        divided,
      ),
    );

    expect(screen.countOf("the run")).toBe(1);

    expect(screen.countOf("=== the run ===")).toBe(0);

    const rule = screen.ink("the run");
    expect(screen.ink("subtasks.json").y).toBeLessThan(rule.y);
    expect(rule.y).toBeLessThan(screen.ink("47 tests").y);

    expect(platesAround(screen, "the run")).toHaveLength(0);

    const cards = bands(screen);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.y + cards[0]!.height).toBeLessThan(rule.y);

    const rules = hairlinesOn(screen, "the run");
    expect(rules).toHaveLength(2);
    const [left, right] = [rules[0]!, rules[1]!];
    expect(left.x).toBeLessThan(rule.x);
    expect(left.x + left.width).toBeLessThanOrEqual(rule.x);
    expect(right.x).toBeGreaterThanOrEqual(rule.x + rule.width);

    expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(4);

    expect(Number(rule.element.style.fontWeight ?? 400)).toBeLessThan(500);
  });

  test("a divider the answer never named is drawn, and never printed", async () => {
    const divided = [
      "src/plan.ts:3:  const plan = load(state);",
      "src/board.ts:9:  return plan.items.length;",
      "src/queue.ts:14:  push(plan, step);",
      "src/lanes.test.ts:21:  expect(lanes(plan)).toHaveLength(2);",
      "src/timeline.ts:33:  draw(plan.lanes);",
      "src/model.ts:44:  plan.updated = now();",
      "---",
      "src/lanes.ts:12:  export const lanes = (steps) => steps;",
      "src/lanes.ts:19:  return steps.flatMap(toLane);",
      "src/lane.ts:7:  export function toLane(step) {",
    ].join("\n");
    const screen = await logRow(
      call(
        "c-bare-rule",
        "grep -n plan src/ | head; echo ---; grep -n lanes src/",
        divided,
      ),
    );

    expect(screen.countOf("---")).toBe(0);

    const cards = bands(screen);
    expect(cards).toHaveLength(2);
    const [top, bottom] = [cards[0]!, cards[1]!];
    const seams = hairlines(screen).filter(
      ({ bounds }) => bounds.y > top.y + top.height && bounds.y < bottom.y,
    );
    expect(seams).toHaveLength(1);
    const seam = seams[0]!.bounds;
    expect(seam.width).toBeGreaterThanOrEqual(top.width - 2);
  });

  test("a leftover run of one line prints as a line, not as a card", async () => {
    const glued = [
      "140:export const clipText = (text: string, max: number): string =>",
      "141-  text.length <= max ? text : `${text.slice(0, max)}\u2026`;",
      "73",
    ].join("\n");
    const screen = await logRow(
      call(
        "c-left",
        "rg -n clipText -A14 src/plugins/core/lib/agent/toolText.ts | head -40; bun -e 'console.log(s.length)'",
        glued,
      ),
    );

    expect(screen.says("73")).toBe(true);

    const cards = bands(screen);
    expect(cards).toHaveLength(1);
    expect(platesAround(screen, "73")).toHaveLength(0);
    const card = cards[0]!;
    const line = screen.ink("73");

    expect(line.x).toBe(INSET);
    expect(line.y).toBeGreaterThan(card.y + card.height);
  });

  test("a search's hits are not summed above the plate of hits", async () => {
    const hits = [
      "src/plan.ts:3:  const plan = load(state);",
      "src/board.ts:9:  return plan.items.length;",
    ].join("\n");
    const screen = await logRow(
      call(
        "c-figures-out",
        "ls -la state/ && rg plan src",
        `${LISTING}\n=== the hits ===\n${hits}`,
      ),
    );

    const cards = bands(screen);
    expect(cards).toHaveLength(2);
    const listingCard = platesAround(screen, "subtasks.json")[0];

    const hitsCard = platesAround(screen, "src/plan.ts")[0];
    if (listingCard === undefined || hitsCard === undefined)
      throw new Error("a block of the answer lost its plate");
    expect(hitsCard.y).toBeGreaterThan(listingCard.y + listingCard.height);

    expect(screen.says("search hits")).toBe(false);

    const seam = screen.ink("the hits");
    expect(platesAround(screen, "the hits")).toHaveLength(0);
    expect(seam.y).toBeLessThan(hitsCard.y);
    expect(seam.y).toBeGreaterThanOrEqual(listingCard.y + listingCard.height);
  });

  test("a test tally states the runner's figures instead of printing its summary lines", async () => {
    const screen = await logRow(
      call("c-tests", "bun vitest run 2>&1 | tail -4", SUMMARY),
    );

    expect(
      screen.says(
        "bun vitest run 2>&1 | tail -4 · 47 tests · 3 failed · 8 files · 2.66s",
      ),
    ).toBe(true);

    expect(screen.says("Test Files")).toBe(false);
    expect(plates(screen)).toHaveLength(0);
  });

  test("a run that printed its files opens them, and the failure keeps its text", async () => {
    const screen = await logRow(call("c-run-tree", "bun vitest run", RUN));

    expect(
      screen.says(
        "bun vitest run \u00b7 21 tests \u00b7 1 failed \u00b7 2 files \u00b7 4.21s",
      ),
    ).toBe(true);

    expect(screen.words()).toContain("src/engine.test.ts");
    expect(screen.words()).toContain("reads the surest candidate");
    expect(screen.words()).toContain("src/segment.test.ts");

    expect(screen.codeMentions("expected 0 to be 3")).toBeGreaterThan(0);
    const around = platesAround(screen, "expected 0 to be 3");
    const namePlates = platesAround(screen, "reads the surest candidate");
    expect(around.length).toBe(1);
    expect(namePlates.length).toBe(1);
    expect(around[0]).toEqual(namePlates[0]);

    const file = screen.ink("src/engine.test.ts").x;
    const names = new Set([
      screen.ink("reads the surest candidate").x,
      screen.ink("keeps the note off the lines").x,
    ]);
    expect(names.size).toBe(1);
    const testAt = [...names][0];
    expect(testAt).toBeGreaterThan(file);
    expect(screen.ink("AssertionError: expected 0 to be 3").x).toBe(testAt);
    expect(screen.ink("src/segment.test.ts").x).toBe(file);

    expect(screen.mentions("tests")).toBe(1);

    expect(screen.says("Failed Tests 1")).toBe(false);
    expect(screen.mentions("src/engine.test.ts")).toBe(1);
  });

  test("a run stands open: no file folds, and nothing on the row answers a click", async () => {
    const verbose = [
      " RUN  v4.1.11 /home/dana/checkout",
      "",
      " \u2713 src/segment.test.ts (3 tests) 31ms",
      "     \u2713 cuts the answer at its markers 12ms",
      "     \u2713 keeps the surest reading 8ms",
      "     \u2713 refuses a reading that ate lines 6ms",
      "",
      " Test Files  1 passed (1)",
      "      Tests  3 passed (3)",
      "   Duration  1.02s",
    ].join("\n");
    const screen = await logRow(
      call("c-run-open", "vitest run --reporter=verbose", verbose),
    );

    expect(screen.says("keeps the surest reading")).toBe(true);
    expect(plates(screen)).toHaveLength(1);

    await screen.clickOn("src/segment.test.ts");
    expect(screen.says("keeps the surest reading")).toBe(true);
    expect(screen.says("cuts the answer at its markers")).toBe(true);
    expect(screen.says("is already gone")).toBe(false);
    expect(plates(screen)).toHaveLength(1);
  });

  test("a run cut to its names still opens them, and states no figure it did not read", async () => {
    const command =
      'bun test test/ui/lensRows.test.tsx 2>&1 | grep -B12 "^(fail)"';
    const screen = await logRow(call("c-cut", command, CUT_RUN));

    expect(screen.says(command)).toBe(true);
    expect(screen.says(`${command} \u00b7`)).toBe(false);

    expect(screen.says("a table keeps its columns aligned")).toBe(true);
    expect(screen.codeMentions("Received: false")).toBeGreaterThan(0);
    expect(plates(screen)).toHaveLength(1);

    expect(screen.mentions("the run")).toBe(0);

    const at = screen.ink("a table keeps its columns aligned").x;
    const named = await logRow(call("c-cut-named", "bun vitest run", RUN));
    expect(at).toBe(named.ink("src/engine.test.ts").x);
  });

  test("a row of two lines is its lines, and the list runs at that height", async () => {
    const hits = [
      "src/processes.ts:199:        onClick={() => onKill(entry.id)}",
      'src/calendar.ts:314:        <Button icon="chevron-left" onClick={() => step(-1)} />',
    ].join("\n");
    const screen = await logRow(call("c-hits-pitch", "rg onKill src", hits));

    const lead = screen.ink("(entry.");
    const detail = screen.ink("src/processes.ts");
    const next = screen.ink("chevron-left");

    expect(Number(lead.element.style.fontWeight ?? 400)).toBeLessThan(500);

    const inside = detail.y - (lead.y + lead.height);
    const between = next.y - (detail.y + detail.height);
    expect(between).toBeGreaterThan(inside);

    const boxes = rowDivs(screen).map((element) => screen.boundsOf(element)!);
    const [box, second] = [boxes[0]!, boxes[1]!];
    expect(box.height).toBe(ROW_HEIGHT + detail.height);

    expect(second.y).toBe(box.y + box.height);

    // The line the hit stands on rides the address, not a column of its own.
    expect(detail.text).toBe("src/processes.ts:199");
  });

  test("a row of one line stands at the window's own row height", async () => {
    const checks = [0, 1, 2, 3, 4, 5]
      .map(
        (at) => `icon_name_${at}`.padEnd(22) + (at % 3 === 0 ? " NO" : " yes"),
      )
      .join("\n");
    const screen = await logRow(
      call("c-check-pitch", "check-icons.sh", checks),
    );

    const boxes = rowDivs(screen).map((element) => screen.boundsOf(element)!);
    expect(boxes.length).toBe(6);

    const heights = boxes.map((box) => Math.round(box.height));

    expect(heights[0]).toBe(ROW_HEIGHT);
    expect(heights.slice(1)).toEqual(
      heights.slice(1).map(() => ROW_HEIGHT + HAIRLINE),
    );
  });

  test("the rule that divides two rows runs straight, and squares its ends", async () => {
    const hits = [
      "src/legalize/lib/search.ts:254:  const credential = await credentialOf(input.tokenProgram);",
      "src/legalize/lib/http.ts:51:export const GH_TOKEN_TIMEOUT_MS = 5_000;",
    ].join("\n");
    const screen = await logRow(
      call("c-square-rule", "rg credentialOf src/legalize", hits),
    );

    const rows = rowDivs(screen);
    expect(rows).toHaveLength(2);

    for (const row of rows) {
      expect(Number(row.style.borderRadius ?? 0)).toBe(0);
    }

    const boxes = rows.map((element) => screen.boundsOf(element)!);
    expect(new Set(boxes.map((box) => Math.round(box.x))).size).toBe(1);
    expect(
      new Set(boxes.map((box) => Math.round(box.x + box.width))).size,
    ).toBe(1);
  });

  test("a hit's line is painted as the source it is, and the path under it is not", async () => {
    const hits = [
      "src/plan.ts:3:  const plan = load(state);",
      "src/board.ts:9:  return plan.items.length;",
    ].join("\n");
    const screen = await logRow(call("c-hit-inks", "rg plan src", hits));

    const lead = screen.ink("load");
    const runs = screen
      .every("text")
      .map((element) => ({ element, text: element.text ?? "" }))
      .filter((entry) => entry.text !== "")
      .filter((entry) => {
        const box = screen.boundsOf(entry.element);
        return box !== null && Math.abs(box.y - lead.y) <= 1;
      });

    expect(runs.length).toBeGreaterThan(1);

    expect(runs.map((entry) => entry.text).join("")).toContain(
      "const plan = load(state);",
    );

    expect(screen.mentions("src/plan.ts")).toBe(1);
  });

  test("a match's neighbours stand where the file has them, with nothing hung in front", async () => {
    const context = [
      "41:  const lane = laneColumn(t);",
      "42-  return lane + LANE_GAP;",
      "43-}",
    ].join("\n");
    const screen = await logRow(
      call("c-context-run", "grep -n -A2 laneColumn src/plan.tsx", context),
    );

    expect(screen.says("\u21b3")).toBe(false);

    const match = screen.ink("const");
    const neighbour = screen.ink("return");
    const closing = screen.ink("}");
    expect(Math.abs(neighbour.x - match.x)).toBeLessThanOrEqual(2);
    expect(match.x - closing.x).toBeGreaterThanOrEqual(8);

    // The address under the match carries its line, so no number stands in front.
    expect(screen.countOf("41")).toBe(0);
  });

  test("hits the file stands at different depths still read down one column", async () => {
    const hits = [
      "src/plan.ts:3:  const plan = load(state);",
      "src/board.ts:41:        return items.length;",
      "src/board.ts:60:}",
    ].join("\n");
    const screen = await logRow(call("c-hits-flush", "rg plan src", hits));

    const shallow = screen.ink("const");
    const deep = screen.ink("return");
    const brace = screen.ink("}");
    expect(Math.abs(deep.x - shallow.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(brace.x - shallow.x)).toBeLessThanOrEqual(1);
  });

  test("a hit prints its place with its path, and no column of numbers stands beside the body", async () => {
    const hits = [
      "src/plan.ts:8:const lane = laneHeightOf(steps);",
      "src/board.ts:240:const write = board.push(steps);",
      "src/clock.ts:5120:const credit = stretch.steps;",
    ].join("\n");
    const screen = await logRow(call("c-hits-address", "rg lane src", hits));

    const places = [
      "src/plan.ts:8",
      "src/board.ts:240",
      "src/clock.ts:5120",
    ].map((place) => screen.ink(place));

    // The number has no column of its own: it closes the address.
    expect(screen.countOf("8")).toBe(0);
    expect(screen.countOf("240")).toBe(0);
    expect(screen.countOf("5120")).toBe(0);

    // The bodies of hits still read down one column, whatever the address says.
    const bodies = screen.inkOf("const");
    const lefts = bodies.map((entry) => entry.x);
    expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(1);

    for (const [at, place] of places.entries()) {
      expect(place.y).toBeGreaterThan(bodies[at]!.y);
    }
  });

  test("nothing in a read answer answers a pointer", async () => {
    const hits = [
      "src/processes.ts:199:        onClick={() => onKill(entry.id)}",
      'src/calendar.ts:314:        <Button icon="chevron-left" onClick={() => step(-1)} />',
    ].join("\n");
    const screen = await logRow(call("c-inert", "rg onKill src", hits));

    const rows = rowDivs(screen);
    expect(rows).toHaveLength(2);

    for (const row of rows) {
      expect(row.style.hover).toBeUndefined();
      expect(row.style.active).toBeUndefined();
      expect(row.style.cursor).toBeUndefined();
    }

    const plate = plates(screen)[0];
    if (plate === undefined) throw new Error("the answer lost its plate");
    for (const element of screen.every("div")) {
      if (element.style.cursor !== "pointer") continue;
      const bounds = screen.boundsOf(element);
      expect(bounds === null || bounds.y < plate.y).toBe(true);
    }

    await screen.clickOn("src/processes.ts");
    expect(screen.says("is already gone")).toBe(false);

    expect(screen.codeMentions("onKill(entry.id)")).toBe(1);
    expect(plates(screen)).toHaveLength(1);
  });

  test("a patch's rows stand inside the card with the same inset on both edges", async () => {
    const screen = await logRow(call("c-patch-inset", "jj diff --git", PATCH));
    const plate = plates(screen)[0];
    if (plate === undefined) throw new Error("the patch lost its plate");

    const rows = fills(screen).filter(({ bounds }) => {
      if (bounds === null) return false;
      return (
        bounds.y >= plate.y - 1 &&
        bounds.y + bounds.height <= plate.y + plate.height + 1 &&
        bounds.height > 8 &&
        bounds.height < plate.height
      );
    });
    expect(rows.length).toBeGreaterThan(0);
    for (const { bounds } of rows) {
      if (bounds === null) continue;
      const left = bounds.x - plate.x;
      const right = plate.x + plate.width - (bounds.x + bounds.width);
      expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    }
  });

  test("an answer no lens read still says where the agent divided it", async () => {
    const output = [
      "utils",
      "window",
      "=== the src tree ===",
      "bonpreu",
      "calendar",
      "duckdb",
    ].join("\n");
    const screen = await logRow(
      call("c-div-raw", 'ls && echo "=== the src tree ===" && ls src', output),
    );

    expect(screen.countOf("the src tree")).toBe(1);
    expect(screen.countOf("=== the src tree ===")).toBe(0);
    expect(hairlinesOn(screen, "the src tree")).toHaveLength(2);

    const cards = bands(screen);
    expect(cards).toHaveLength(2);
    expect(cards[1]!.y).toBeGreaterThan(cards[0]!.y + cards[0]!.height);
    expect(platesAround(screen, "bonpreu")[0]).toEqual(cards[1]);
    expect(platesAround(screen, "window")[0]).toEqual(cards[0]);

    expect(screen.says("bonpreu")).toBe(true);
    expect(screen.says("window")).toBe(true);
  });

  test("a divided answer nothing read keeps the log's own line budget", async () => {
    const line = (unit: string, at: number): string =>
      `nov 16 09:${String(at % 60).padStart(2, "0")}:01 host mu[${String(4000 + at)}]: ${unit} frame ${String(at)} painted in ${String(4 + (at % 9))}ms, queue drained`;
    const first = Array.from({ length: 30 }, (_, at) => line("chat", at));
    const second = Array.from({ length: 40 }, (_, at) => line("bun", at));
    const screen = await logRow(
      call(
        "c-div-cut",
        "journalctl -u mu -n 30; echo '=== build ==='; journalctl -u build -n 40",
        [...first, "=== build ===", ...second].join("\n"),
      ),
    );

    expect(screen.says("\u2026 30 earlier lines (70 total)")).toBe(true);
    expect(screen.says("bun frame 39 painted")).toBe(true);
    expect(screen.says("chat frame 0 painted")).toBe(false);
  });

  test("a clean run states its state in one figure, on one line, like a failing one", async () => {
    const clean = await logRow(
      call(
        "c-clean",
        "bun vitest run",
        [
          " Test Files  8 passed (8)",
          "      Tests  47 passed (47)",
          "   Duration  2.11s",
        ].join("\n"),
      ),
    );

    expect(
      clean.says("bun vitest run · 47 tests · all passed · 8 files · 2.11s"),
    ).toBe(true);

    expect(clean.says("Test Files")).toBe(false);
    expect(plates(clean)).toHaveLength(0);
  });

  test("a table is drawn as a data grid, one column for every word the header names", async () => {
    const screen = await logRow(call("c-ps", "ps aux | head -4", PS));

    expect(screen.says("3 rows · 11 columns")).toBe(true);

    // Not a wall of text padded into columns: a grid, so the cells carry the
    // columns themselves and nothing is set in a code block.
    expect(screen.every("code")).toHaveLength(0);

    // Every column stands under the header word that names it.
    for (const [head, cell] of [
      ["USER", "root"],
      ["%CPU", "21.5"],
      ["COMMAND", "/nix/store/firefox"],
    ] as const)
      expect(screen.inkOf(cell)[0]?.x).toBe(screen.ink(head).x);

    // A column of figures lines up on its last digit; a column of words does not.
    expect(faceOf(screen, "1184489", "textAlign")).toBe("right");
    expect(faceOf(screen, "1184489", "fontFamily")).toBe(TYPE.fontFamilyMono);

    // What a program printed, so the grid stands at the caption size the
    // transcript prints output in, not at the reading size a table wears for the
    // words a person wrote.
    const cell = screen.inkOf("1184489")[0];
    if (cell === undefined) throw new Error("the grid's cell is not on screen");
    expect(inkSizeOf(screen, cell)).toBe(TYPE.caption);
    expect(inkSizeOf(screen, cell)).toBeLessThan(TYPE.list);
    expect(faceOf(screen, "/nix/store/firefox", "textAlign")).toBe("left");

    // And a wide column costs only itself: the last column is still on the row.
    const plate = plates(screen)[0]!;
    const last = screen.ink("COMMAND");
    expect(last.x + last.width).toBeLessThanOrEqual(plate.x + plate.width);
  });

  test("the data grid's rows wear no hover and answer no pointer", async () => {
    const screen = await logRow(call("c-ps-inert", "ps aux | head -4", PS));

    const rows = gridRows(screen);
    expect(rows).toHaveLength(3);

    for (const row of rows) {
      // adwaita-gpuix's table row lights up under the pointer on its own, which
      // is right for a row a panel picks; the grid is what a program printed,
      // so the grid overrides that fill away and hands the row no handler.
      expect(row.style.hover).toBeUndefined();
      expect(row.style.active).toBeUndefined();
      expect(row.style.cursor).not.toBe("pointer");
      expect([...row.events]).toEqual([]);
    }

    // A pointer crossing the grid, and a click into a cell, change nothing: no
    // row is picked, no second plate stands up, the answer is as it was.
    await screen.clickOn("1184489");
    expect(plates(screen)).toHaveLength(1);
    expect(screen.says("3 rows \u00b7 11 columns")).toBe(true);
  });

  test("a table is a grid even when its last column is a verdict", async () => {
    const screen = await logRow(call("c-log", "mu-log", CHANGES));

    expect(screen.says("3 rows · 4 columns")).toBe(true);

    // A checklist reading would have kept one word of each row and badged it.
    expect(screen.says("3 names")).toBe(false);

    expect(screen.ink("aa85e8fdc7e7").x).toBe(screen.ink("commit").x);
    expect(screen.ink("vkoxwqlrnpvw").x).toBe(screen.ink("change").x);
    expect(screen.inkOf("feat(music):")[0]?.x).toBe(screen.ink("message").x);
    expect(screen.inkOf("ok")[0]?.x).toBe(screen.ink("status").x);
  });

  test("a patch is drawn by the diff widget the edit rows use, not as text", async () => {
    const screen = await logRow(call("c-patch", "jj diff --git", PATCH));

    expect(screen.says("1 file · 1 hunk · +1 · \u22121")).toBe(true);
    expect(screen.says("src/a.ts")).toBe(true);

    expect(screen.codeMentions("const y = 3;")).toBeGreaterThan(0);
    expect(platesAround(screen, "src/a.ts").length).toBe(1);
  });

  test("a change's files wear the rows the app wears for a changed file", async () => {
    const screen = await logRow(
      call("c-numstat", "git diff --numstat", NUMSTAT),
    );

    expect(screen.says("useChangesActions.ts")).toBe(true);
    expect(screen.says("+23")).toBe(true);
    expect(platesAround(screen, "useChangesActions.ts").length).toBe(1);

    expect(
      screen.says(
        "git diff --numstat \u00b7 2 files \u00b7 +25 \u00b7 \u221244",
      ),
    ).toBe(true);
    expect(platesAround(screen, "2 files")).toEqual([]);
  });

  test("a stat's files wear the same change rows, and its bar stays a picture", async () => {
    const screen = await logRow(call("c-stat", "jj diff --stat", STAT));

    expect(screen.says("useChangesActions.ts")).toBe(true);
    expect(platesAround(screen, "useChangesActions.ts").length).toBe(1);

    expect(screen.says("66")).toBe(true);
    expect(screen.says("+66")).toBe(false);
    expect(screen.says("-66")).toBe(false);

    expect(screen.says("docs/screens/plugins.png")).toBe(true);
    expect(
      screen.says(
        "jj diff --stat \u00b7 3 files \u00b7 1 binary \u00b7 +8 \u00b7 \u221260",
      ),
    ).toBe(true);
  });

  test("a listing that spelled whole paths is drawn as the tree it spells", async () => {
    const screen = await logRow(
      call("c-find", "find src -name '*.test.ts'", FIND),
    );

    expect(screen.says("engine.test.ts")).toBe(true);
    expect(screen.says("src/plugins/lenses/lib/engine.test.ts")).toBe(false);

    const shallow = screen.inkOf("engine.test.ts")[0];
    const deep = screen.inkOf("stat.test.ts")[0];
    if (shallow === undefined || deep === undefined)
      throw new Error("the tree's rows are not on screen");
    expect(shallow.x).toBeLessThan(deep.x);

    expect(inkSizeOf(screen, shallow)).toBe(TYPE[ROW_LEAD]);
    expect(inkSizeOf(screen, shallow)).toBeLessThan(TYPE.list);

    expect(screen.says("not shown")).toBe(false);
  });

  test("jj's own diff form is drawn as a diff, not as a wall of line numbers", async () => {
    const screen = await logRow(call("c-jj", "jj diff -r @-", JJ));

    expect(
      screen.says("jj diff -r @- \u00b7 1 file \u00b7 +1 \u00b7 \u22121"),
    ).toBe(true);

    expect(
      screen.codeMentions("the keys the panel and its files take"),
    ).toBeGreaterThan(0);

    expect(
      screen.says("Modified regular file src/plugins/vcs/lib/keymap.ts:"),
    ).toBe(false);
  });

  test("a column of verdicts is read as a checklist, and states its figures once", async () => {
    const checks = Array.from(
      { length: 40 },
      (_, at) =>
        `icon_name_${String(at).padStart(2, "0")}`.padEnd(22) +
        (at % 3 === 0 ? " NO" : " yes"),
    ).join("\n");
    const screen = await logRow(call("c-check", "check-icons.sh", checks));

    expect(screen.says("check-icons.sh · 40 names · 14 no · 26 ok")).toBe(true);

    expect(screen.mentions("icon_name_00")).toBe(1);

    expect(screen.mentions("not shown")).toBe(0);

    expect(screen.countOf("no")).toBe(8);
    expect(screen.countOf("ok")).toBe(16);
  });

  test("a table longer than the grid states its figures once, on the header", async () => {
    const rows = Array.from(
      { length: 40 },
      (_, at) =>
        `root  ${String(at).padStart(4)}  0.0  0.0  21400  /run/process-${String(at)}`,
    ).join("\n");
    const screen = await logRow(
      call("c-wide", "ps aux", `USER    PID %CPU %MEM    VSZ COMMAND\n${rows}`),
    );

    expect(screen.says("ps aux · 40 rows · 6 columns")).toBe(true);

    expect(screen.mentions("not shown")).toBe(0);
  });

  test("a command that printed a file paints it as source, in the file's own colours", async () => {
    const source = [
      'import { describe, expect, test } from "vitest";',
      "",
      "const open = () => screen(scene);",
      "",
      'describe("a plan pane", () => {',
      '  test("the lane stands ahead of the name", async () => {',
      "    expect(gap).toBeGreaterThan(0);",
      "  });",
      "});",
    ].join("\n");
    const screen = await logRow(
      call("c-cat", "sed -n '1,120p' test/ui/planPane.test.tsx", source),
    );

    expect(screen.says("sed -n '1,120p' test/ui/planPane.test.tsx")).toBe(true);

    expect(screen.mentions("lines")).toBe(0);

    expect(screen.every("code").length).toBeGreaterThan(0);
    expect(screen.codeMentions("toBeGreaterThan")).toBeGreaterThan(0);
    expect(plates(screen)).toHaveLength(1);
  });

  test("the marker the agent drew is the only name the answer's parts get", async () => {
    const output = [LISTING, "=== tests ===", SUMMARY].join("\n");
    const screen = await logRow(
      call("c-mixed", "ls -la; echo '=== tests ==='; bun vitest run", output),
    );

    expect(screen.countOf("tests")).toBe(1);
    expect(screen.says("3 entries · 1 dir · 634 B")).toBe(true);
    expect(screen.says("47 tests · 3 failed · 8 files · 2.66s")).toBe(true);
  });

  test("a cut answer says where the whole of it went, once, under the readings", async () => {
    const output = `${PS}\n\n[Showing lines 1-4 of 900. Full output: /tmp/pi-bash-9c1f.log]`;
    const screen = await logRow(call("c-cut", "ps aux", output));

    expect(screen.says("/tmp/pi-bash-9c1f.log")).toBe(true);
    expect(screen.mentions("Showing lines 1-4 of 900")).toBe(1);
  });
});

describe("a call that is still being written", () => {
  test("a write streams the file it is making, from the pen forwards", async () => {
    const content = Array.from(
      { length: 20 },
      (_, i) => `export const line${String(i + 1)} = 1;`,
    ).join("\n");
    const screen = await logRow(
      toolCallFixture(
        "c-write",
        "write",
        { path: "src/big.ts", content },
        "running",
      ),
    );

    expect(screen.says("src/big.ts")).toBe(true);

    expect(screen.mentions("lines so far")).toBe(0);
    expect(screen.mentions("last 12 shown")).toBe(0);

    expect(screen.codeMentions("line20")).toBeGreaterThan(0);
    expect(screen.codeMentions("line1 =")).toBe(0);
    expect(plates(screen)).toHaveLength(1);
  });

  test("an edit streams the text it is writing, and says no figure about a patch", async () => {
    const screen = await logRow(
      toolCallFixture(
        "c-edit-run",
        "edit",
        {
          path: "src/a.ts",
          edits: [
            { oldText: "const y = 2;", newText: "const y = 3;\nconst z = 4;" },
          ],
        },
        "running",
      ),
    );

    expect(screen.says("src/a.ts \u00b7 1 edit")).toBe(true);
    expect(screen.mentions("lines so far")).toBe(0);
    expect(screen.codeMentions("const z = 4;")).toBeGreaterThan(0);
    expect(plates(screen)).toHaveLength(1);
  });

  test("a read that has not answered stops at its header", async () => {
    const screen = await logRow(
      toolCallFixture("c-read-run", "read", { path: "src/a.ts" }, "running"),
    );

    expect(screen.says("src/a.ts")).toBe(true);
    expect(screen.says("reading")).toBe(false);

    expect(plates(screen)).toHaveLength(0);
  });

  test("a read cut to its notice paints the file's lines, read off the paint", async () => {
    const askedFor: string[] = [];
    const project: ProjectSource = {
      ...STAGE_SOURCE,
      readFile: async (path) => {
        askedFor.push(path);
        return await STAGE_SOURCE.readFile(path);
      },
    };

    const screen = await logScene({
      items: [
        toolCallFixture(
          "c-read-cut",
          "read",
          { path: "src/plugins/core/components/media.ts" },
          "ok",
          "[Showing lines 1-3 of 9]",
        ),
      ],
      project,
      repo: STAGE_REPO,
    });

    // The file is asked for during the paint that first mounted the row, and
    // lands a turn later: the row's lines arrive on the paint after that.
    await screen.frame();

    expect(askedFor.length).toBe(1);
    // The notice alone says nothing about the file: the line below it does.
    expect(screen.codeMentions("mediaKind")).toBeGreaterThan(0);
  });

  test("an answer carrying its own lines asks the disk for no file at all", async () => {
    const askedFor: string[] = [];
    const project: ProjectSource = {
      ...STAGE_SOURCE,
      readFile: async (path) => {
        askedFor.push(path);
        return await STAGE_SOURCE.readFile(path);
      },
    };

    const screen = await logScene({
      items: [
        toolCallFixture(
          "c-read-whole",
          "read",
          { path: "src/plugins/core/components/media.ts" },
          "ok",
          'export const TILE_FIT = "cover";\nexport const PREVIEW_FIT = "contain";',
        ),
      ],
      project,
      repo: STAGE_REPO,
    });

    expect(screen.codeMentions("PREVIEW_FIT")).toBeGreaterThan(0);
    expect(askedFor.length).toBe(0);
  });

  test("a call of a tool no plugin named is still printed whole", async () => {
    const screen = await logRow(
      toolCallFixture(
        "c-unclaimed",
        "some_provider_tool",
        { query: "notes" },
        "ok",
        "a line the log has no lens for\nand its second",
      ),
    );

    expect(screen.says("a line the log has no lens for")).toBe(true);
    expect(screen.says("and its second")).toBe(true);
    expect(plates(screen)).toHaveLength(1);
  });
});

describe("a call no lens could read", () => {
  test("it prints exactly what the program printed", async () => {
    const screen = await logRow(
      call(
        "c-raw",
        "echo hi",
        "hello world\nand the second line of the answer",
      ),
    );

    expect(screen.says("hello world")).toBe(true);
    expect(screen.says("and the second line of the answer")).toBe(true);

    expect(screen.mentions("·")).toBe(0);
    expect(platesAround(screen, "hello world").length).toBe(1);
  });

  test("a stopped call keeps the reason on the stopped plate", async () => {
    const screen = await logRow(
      call(
        "c-fail",
        "make deploy",
        "make: *** [Makefile:12: deploy] Error 1",
        "error",
      ),
    );

    expect(screen.says("make: *** [Makefile:12: deploy] Error 1")).toBe(true);
    expect(
      platesAround(screen, "make: *** [Makefile:12: deploy] Error 1").length,
    ).toBe(1);
  });

  test("what pi says about a stopped command stands outside the card it stopped on", async () => {
    const screen = await logRow(
      call(
        "c-exit",
        "cat state/missing",
        "cat: state/missing: No such file or directory\n\nCommand exited with code 1",
        "error",
      ),
    );

    const card = plates(screen)[0];
    if (card === undefined) throw new Error("the stopped call lost its plate");

    const said = screen.ink("Command exited with code 1");
    expect(platesAround(screen, "Command exited with code 1")).toHaveLength(0);
    expect(said.x).toBe(INSET);
    expect(said.y).toBeGreaterThan(card.y + card.height);

    const printed = screen.ink("No such file or directory");
    expect(platesAround(screen, "No such file or directory")[0]).toEqual(card);
    expect(printed.y).toBeGreaterThan(card.y);
    expect(printed.y).toBeLessThan(card.y + card.height);
  });

  test("a call still running prints its streamed tail rather than a reading of a half-answer", async () => {
    const screen = await logRow(
      toolCallFixture(
        "c-run",
        BASH_COMMAND,
        { command: "bun vitest run" },
        "running",
        " RUN  v4.1.10\n\n ✓ src/a.test.ts (3 tests)",
      ),
    );

    expect(screen.says("✓ src/a.test.ts (3 tests)")).toBe(true);
    expect(screen.says("tests ·")).toBe(false);
  });
});

const MEDIA_FILE = "src/plugins/core/components/media.ts";

const EDIT_PATCH = [
  `--- a/${MEDIA_FILE}`,
  `+++ b/${MEDIA_FILE}`,
  "@@ -6,7 +6,7 @@",
  " export function mediaKind(mimeType: string): string {",
  '-   return subtype.replace(/^x-/, "");',
  '+   return subtype.replace(/^x+/, "");',
  " }",
].join("\n");

const EDIT_FINDINGS = [
  {
    file: MEDIA_FILE,
    line: 6,
    column: 9,
    code: "TS6133",
    severity: "warning",
    message: "'base' is declared but its value is never read.",
  },
];

const editCall = (
  id: string,
  status: ToolFixture["status"],
  details: unknown,
) =>
  toolCallFixture(
    id,
    "edit",
    { path: MEDIA_FILE },
    status,
    `Successfully replaced 1 block(s).${
      details === undefined
        ? ""
        : "\ntsc --noEmit reported:\nsrc…: 'base' is declared but its value is never read."
    }`,
    details === undefined ? {} : { details },
  );

describe("a call whose tool checked the file it wrote", () => {
  test("the finding stands on a plate of its own, under the plate the patch wears", async () => {
    const clean = await logRow(editCall("c-edit-clean", "ok", undefined));

    expect(plates(clean)).toHaveLength(1);
    const cleanGround = plates(clean)[0]?.element.style.backgroundColor;
    clean.unmount();

    const checked = await logRow(
      editCall("c-edit-checked", "ok", {
        patch: EDIT_PATCH,
        diagnostics: EDIT_FINDINGS,
      }),
    );

    const ordered = plates(checked).sort((a, b) => a.y - b.y);
    expect(ordered).toHaveLength(2);

    expect(ordered[0]?.element.style.backgroundColor).toEqual(cleanGround);

    const sentence = "'base' is declared but its value is never read.";
    const [patchPlate, findingsPlate] = ordered;
    expect(platesAround(checked, sentence)[0]).toEqual(findingsPlate);
    expect(findingsPlate!.y).toBeGreaterThan(
      patchPlate!.y + patchPlate!.height,
    );
    checked.unmount();
  });

  test("the header names the file and says what the checker said", async () => {
    const screen = await logRow(
      editCall("c-edit-head", "ok", {
        patch: EDIT_PATCH,
        diagnostics: EDIT_FINDINGS,
      }),
    );

    expect(screen.says(`${MEDIA_FILE} \u00b7 1 warning`)).toBe(true);
  });

  test("the line stands over its caret, and the caret over its sentence", async () => {
    const screen = await logRow(
      editCall("c-edit-caret", "ok", {
        patch: EDIT_PATCH,
        diagnostics: EDIT_FINDINGS,
      }),
    );

    const line = screen.ink("  const base = baseType(mimeType);");
    const caret = screen.ink("^^^^");
    const sentence = screen.ink(
      "'base' is declared but its value is never read.",
    );

    expect(caret.y).toBeGreaterThan(line.y);
    expect(sentence.y).toBeGreaterThan(caret.y);

    expect(caret.x).toBeGreaterThan(line.x);
  });

  test("the row says the sentence and nothing else of the checker's vocabulary", async () => {
    const screen = await logRow(
      editCall("c-edit-code", "ok", {
        patch: EDIT_PATCH,
        diagnostics: EDIT_FINDINGS,
      }),
    );

    expect(screen.says("TS6133")).toBe(false);

    expect(screen.countOf("warning")).toBe(0);

    const caret = screen.ink("^^^^");
    const sentence = screen.ink(
      "'base' is declared but its value is never read.",
    );
    expect(inkColorOf(screen, sentence)).toBe(inkColorOf(screen, caret));
    expect(inkColorOf(screen, sentence)).not.toBe(
      inkColorOf(screen, screen.ink("  const base = baseType(mimeType);")),
    );
  });
});
