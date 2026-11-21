import { afterEach, describe, expect, test } from "bun:test";
import { inkColorOf, releaseAll, type Screen } from "../../../../test/harness";
import {
  INSET,
  logRow,
  logScene,
  plates,
  platesAround,
} from "../../../../test/stage/log";
import { MAX_PATCH_ROWS } from "../../core/lib/agent/patchView";
import { ROW_HEIGHT } from "../../core/lib/ui/tokens";
import { NO_DESCRIPTION } from "../constants";
import {
  DESCRIBE_BODY,
  DESCRIBE_SUBJECT,
  FILE_DIFF_HIDDEN,
  FILE_DIFF_PATH,
  FILE_DIFF_ROWS,
  HISTORY_PATH,
  HISTORY_ROWS,
  LOG_AUTHOR,
  LOG_DESCRIPTIONS,
  LOG_FILTERED_ROWS,
  LOG_ROWS,
  LOG_SINGLE_ROWS,
  OPLOG_ROWS,
  VCS_DESCRIBE_EMPTY_ITEM,
  VCS_DESCRIBE_FAILED_ITEM,
  VCS_DESCRIBE_ITEM,
  VCS_DESCRIBE_REWRITTEN_ITEM,
  VCS_FILE_DIFF_ITEM,
  VCS_FILE_HISTORY_ITEM,
  VCS_LOG_FILTERED_ITEM,
  VCS_LOG_ITEM,
  VCS_LOG_SINGLE_ITEM,
  VCS_OPLOG_ITEM,
} from "../../../../test/fixtures/vcs";

const lanes = (screen: Screen) =>
  screen
    .every("img")
    .map((element) => screen.boundsOf(element))
    .filter((box): box is NonNullable<typeof box> => box !== null)
    .filter((box) => box.height === ROW_HEIGHT)
    .sort((a, b) => a.y - b.y);

const lines = (screen: Screen) =>
  LOG_DESCRIPTIONS.map((description) =>
    screen.ink(description === "" ? NO_DESCRIPTION : description),
  );

afterEach(releaseAll);

const CHANGED = "msrwzmxunmvy";
const COMMIT = "8c1f4ba20d7e";

describe("the log drawn as the history it is", () => {
  test("one lane picture per change, ahead of the line it belongs to", async () => {
    const screen = await logRow(VCS_LOG_ITEM);
    const rows = lanes(screen);

    expect(rows).toHaveLength(LOG_ROWS.length);

    expect(new Set(rows.map((box) => box.x)).size).toBe(1);
    for (const line of lines(screen))
      expect(rows.some((box) => Math.abs(box.y - line.y) <= 6)).toBe(true);
  });

  test("the rows stand at the picture's own pitch, or every dot slides off its line", async () => {
    const screen = await logRow(VCS_LOG_ITEM);
    const rows = lanes(screen);

    const steps = rows.slice(1).map((box, i) => Math.round(box.y - rows[i]!.y));
    expect(steps).toEqual(rows.slice(1).map(() => ROW_HEIGHT));
  });

  test("the description is the fluid column, and the figures stand at the row's end", async () => {
    const screen = await logRow(VCS_LOG_ITEM);

    const stamps = LOG_ROWS.map((row) => screen.ink(row.date.slice(0, 16)));
    const ends = stamps.map((box) => Math.round(box.x + box.width));
    expect(new Set(ends).size).toBe(1);

    const card = plates(screen).sort((a, b) => b.width - a.width)[0]!;
    for (const edge of ends)
      expect(card.x + card.width - edge).toBeLessThan(32);
  });

  test("a change says what a reader acts on, and no hash beside it", async () => {
    const screen = await logRow(VCS_LOG_ITEM);
    for (const row of LOG_ROWS) {
      expect(screen.says(row.change)).toBe(true);

      expect(screen.says(row.commit)).toBe(false);
      expect(screen.says(row.author)).toBe(true);
    }

    expect(screen.says("2026-11-14 12:41")).toBe(true);
    expect(screen.says("2026-11-14 12:41:07 +0100")).toBe(false);

    const ids = LOG_ROWS.map((row) => screen.ink(row.change));
    expect(new Set(ids.map((id) => id.x)).size).toBe(1);
    const rows = lanes(screen);
    for (const [index, id] of ids.entries())
      expect(Math.abs(id.y - rows[index]!.y)).toBeLessThanOrEqual(6);
  });

  test("the bookmark stands on the change it points at, and nowhere else", async () => {
    const screen = await logRow(VCS_LOG_ITEM);
    expect(screen.mentions("main")).toBe(1);
    const mark = screen.ink("main");
    const pointed = screen.ink(LOG_DESCRIPTIONS[2]!);
    expect(Math.abs(mark.y - pointed.y)).toBeLessThanOrEqual(6);
  });

  test("a change with nothing written on it reads quiet, as the stack draws it", async () => {
    const screen = await logRow(VCS_LOG_ITEM);
    const quiet = screen.inkOf(NO_DESCRIPTION)[0]!;
    const said = screen.ink(LOG_DESCRIPTIONS[0]!);

    expect(inkColorOf(screen, quiet)).not.toEqual(inkColorOf(screen, said));
  });

  test("an undo branches the operation log, and the picture is drawn for the branch", async () => {
    const branch = lanes(await logRow(VCS_OPLOG_ITEM));
    const straight = lanes(await logRow(VCS_LOG_ITEM));

    expect(branch).toHaveLength(OPLOG_ROWS.length);
    const steps = branch
      .slice(1)
      .map((box, i) => Math.round(box.y - branch[i]!.y));
    expect(steps).toEqual(branch.slice(1).map(() => ROW_HEIGHT));

    expect(Math.max(...branch.map((box) => box.width))).toBeGreaterThan(
      Math.max(...straight.map((box) => box.width)),
    );
  });

  test("an operation says its own id once", async () => {
    const screen = await logRow(VCS_OPLOG_ITEM);

    for (const row of OPLOG_ROWS) expect(screen.mentions(row.op)).toBe(1);
    expect(screen.says("2026-11-14 12:41")).toBe(true);
    expect(screen.says("abandon change 1c7f9a44")).toBe(true);
  });

  test("a log of one change still stands behind its lane", async () => {
    const screen = await logRow(VCS_LOG_SINGLE_ITEM);

    expect(lanes(screen)).toHaveLength(1);
    for (const row of LOG_SINGLE_ROWS) {
      expect(screen.says(row.change)).toBe(true);
      expect(screen.says(row.commit)).toBe(false);
    }
    expect(screen.says(LOG_AUTHOR)).toBe(true);

    expect(screen.says(NO_DESCRIPTION)).toBe(true);
  });

  test("an answer whose changes are not neighbours is a table, not a crowd of lanes", async () => {
    const screen = await logRow(VCS_LOG_FILTERED_ITEM);

    expect(lanes(screen)).toHaveLength(0);
    for (const row of LOG_FILTERED_ROWS)
      expect(screen.says(row.change)).toBe(true);
  });
});

describe("a file's history, drawn along the file", () => {
  test("the revisions that touched a path stand behind one lane", async () => {
    const screen = await logRow(VCS_FILE_HISTORY_ITEM);
    const rows = lanes(screen);

    expect(rows).toHaveLength(HISTORY_ROWS.length);
    expect(new Set(rows.map((box) => box.x)).size).toBe(1);
    const steps = rows.slice(1).map((box, i) => Math.round(box.y - rows[i]!.y));
    expect(steps).toEqual(rows.slice(1).map(() => ROW_HEIGHT));
  });

  test("one lane wide, however far apart the revisions stand", async () => {
    const file = lanes(await logRow(VCS_FILE_HISTORY_ITEM));
    const stack = lanes(await logRow(VCS_LOG_ITEM));

    const widest = (boxes: { width: number }[]) =>
      Math.max(...boxes.map((box) => box.width));
    expect(widest(file)).toBe(widest(stack));
  });

  test("the row keeps what a reader needs: change, author, number", async () => {
    const screen = await logRow(VCS_FILE_HISTORY_ITEM);
    for (const row of HISTORY_ROWS) {
      expect(screen.says(row.change)).toBe(true);

      expect(screen.says(row.hash)).toBe(false);
    }
    expect(screen.says(LOG_AUTHOR)).toBe(true);
    expect(screen.says("2026-11-15 12:12")).toBe(true);

    expect(screen.mentions(HISTORY_PATH)).toBe(1);

    for (const [index] of HISTORY_ROWS.entries())
      expect(screen.mentions(`#${String(index + 1)}`)).toBe(1);

    expect(screen.says(NO_DESCRIPTION)).toBe(true);
  });
});

describe("a patch longer than the row that shows it", () => {
  test("the header names the patch, and nothing counts the lines the card left out", async () => {
    const screen = await logRow(VCS_FILE_DIFF_ITEM);

    const header = screen.ink("of patch");
    expect(header.text).toContain(FILE_DIFF_PATH);
    expect(header.text).toContain(
      `${String(FILE_DIFF_ROWS.length)} lines of patch`,
    );

    expect(screen.mentions("more lines not shown")).toBe(0);

    expect(
      screen.codeMentions(FILE_DIFF_ROWS[MAX_PATCH_ROWS - 1]!.slice(1)),
    ).toBe(1);
    expect(screen.codeMentions(FILE_DIFF_ROWS[MAX_PATCH_ROWS]!.slice(1))).toBe(
      0,
    );
  });
});

describe("the description a describe wrote", () => {
  test("the card holds the whole message: subject and body, each on its line", async () => {
    const screen = await logRow(VCS_DESCRIBE_ITEM);
    expect(screen.says(DESCRIBE_SUBJECT)).toBe(true);
    for (const line of DESCRIBE_BODY) expect(screen.says(line)).toBe(true);
  });

  test("the message stands in the card, under the header and in one column", async () => {
    const screen = await logRow(VCS_DESCRIBE_ITEM);
    const header = screen.ink("vcs-describe");
    const subject = screen.ink(DESCRIBE_SUBJECT);
    const body = screen.ink(DESCRIBE_BODY[0]);

    expect(subject.y).toBeGreaterThan(header.y);
    expect(subject.x).toBeGreaterThan(INSET);
    expect(body.x).toBe(subject.x);

    expect(body.y).toBeGreaterThan(subject.y);
  });

  test("the message is stated once — the header no longer carries it", async () => {
    const screen = await logRow(VCS_DESCRIBE_ITEM);
    expect(screen.mentions(DESCRIBE_SUBJECT)).toBe(1);
    const headerLine = screen.ink(CHANGED);
    expect(headerLine.text).not.toContain(DESCRIBE_SUBJECT);

    expect(screen.says(CHANGED)).toBe(true);
    expect(screen.says(COMMIT)).toBe(true);
  });

  test("a working copy that took a new change id says which one it was", async () => {
    const screen = await logRow(VCS_DESCRIBE_REWRITTEN_ITEM);
    expect(screen.says("qkpwunvmsrzt")).toBe(true);
    expect(screen.says("was")).toBe(true);

    const moved = screen.ink(CHANGED);
    expect(moved.y).toBeGreaterThan(screen.ink(DESCRIBE_SUBJECT).y);

    expect(screen.mentions(DESCRIBE_SUBJECT)).toBe(1);
  });

  test("a describe that landed no description says so, and draws no empty card of its own", async () => {
    const screen = await logRow(VCS_DESCRIBE_EMPTY_ITEM);
    expect(screen.says("(no description)")).toBe(true);

    expect(screen.says(DESCRIBE_SUBJECT)).toBe(false);
  });

  test("a write that stopped wears the tinted card; the one that landed does not", async () => {
    const screen = await logScene({
      items: [VCS_DESCRIBE_ITEM, VCS_DESCRIBE_FAILED_ITEM],
    });

    const landed = platesAround(screen, DESCRIBE_SUBJECT);
    const stopped = platesAround(screen, "cannot resolve revision zzzzzzzz in");

    expect(landed).toHaveLength(1);
    expect(stopped).toHaveLength(1);
    expect(stopped[0]!.element.style.backgroundColor).not.toEqual(
      landed[0]!.element.style.backgroundColor,
    );
  });

  test("a describe that never reached its revision says why, and still names it", async () => {
    const screen = await logRow(VCS_DESCRIBE_FAILED_ITEM);
    const header = screen.ink("vcs-describe");
    const reason = screen.ink("cannot resolve revision zzzzzzzz in");
    expect(reason.y).toBeGreaterThan(header.y);

    const named = screen
      .words()
      .filter((word) => word.includes("zzzzzzzz") && !word.includes("cannot"));
    expect(named.length).toBe(1);

    expect(screen.says(DESCRIBE_SUBJECT)).toBe(false);
  });
});
