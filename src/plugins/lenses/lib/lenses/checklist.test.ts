import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../../core/lib/lenses/command";
import { checklistLens } from "./checklist";
import { MAX_LENS_ROWS } from "../../../core/lib/lenses/budgets";
import type { LensInput } from "../../../core/lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const CHECKS: readonly (readonly [string, string])[] = [
  ["terminal", "yes"],
  ["play-arrow", "yes"],
  ["stop", "yes"],
  ["close", "yes"],
  ["delete", "yes"],
  ["power-settings-new", "yes"],
  ["memory", "yes"],
  ["dns", "yes"],
  ["bolt", "yes"],
  ["monitoring", "yes"],
  ["activity", "NO"],
  ["hourglass_empty", "NO"],
  ["refresh", "yes"],
  ["restart_alt", "NO"],
  ["play_circle", "NO"],
  ["pause", "yes"],
  ["bug_report", "NO"],
  ["settings", "yes"],
  ["dashboard", "yes"],
  ["device_hub", "NO"],
  ["developer_mode", "NO"],
  ["storage", "yes"],
  ["ads_click", "NO"],
  ["rocket_launch", "NO"],
  ["pending", "yes"],
  ["error", "yes"],
  ["check_circle", "NO"],
  ["radio_button_checked", "NO"],
  ["description", "yes"],
  ["grid-view", "yes"],
  ["table", "yes"],
  ["edit-note", "yes"],
  ["warning", "yes"],
  ["info", "yes"],
  ["search", "yes"],
  ["check", "yes"],
  ["chevron-right", "yes"],
  ["more-vert", "yes"],
  ["cancel", "yes"],
  ["block", "yes"],
  ["remove", "yes"],
  ["play", "NO"],
  ["history", "yes"],
];

const ICONS = CHECKS.map(
  ([name, verdict]) => `${name.padEnd(22)} ${verdict}`,
).join("\n");

const COMMAND =
  'bun -e \'import { ICONS } from "adwaita-gpuix"; for (const n of names) console.log(n.padEnd(22), ICONS[n] !== undefined ? "yes" : "NO");\'';

describe("a checklist", () => {
  test("the first line is one of the answers, not the name of a column", () => {
    const read = checklistLens.read(input(COMMAND, ICONS));
    const block = read?.blocks[0];
    if (block?.kind !== "rows") throw new Error("expected rows");

    expect(block.rows[0]?.primary).toBe("terminal");
    expect(block.rows[0]?.badge).toBe("ok");
    expect(block.rows[10]?.primary).toBe("activity");
    expect(block.rows[10]?.badge).toBe("no");

    expect(block.rows).toHaveLength(MAX_LENS_ROWS);
    expect(block.hidden).toBe(43 - MAX_LENS_ROWS);
  });

  test("the header counts the verdicts, the exceptions first", () => {
    const read = checklistLens.read(input(COMMAND, ICONS));

    expect(read?.caption).toBe("43 names · 12 no · 31 ok");

    expect(read?.tone).toBe("warn");
    const clean = "alpha   yes\nbeta    yes\ngamma   yes";
    expect(checklistLens.read(input(COMMAND, clean))?.tone).toBeUndefined();
  });

  test("every line of the run is accounted for", () => {
    const read = checklistLens.read(input(COMMAND, ICONS));
    expect(read?.consumed).toBe(CHECKS.length);
  });

  test("a verdict column that is not a column is prose, and scores nothing", () => {
    const sentences = ["no, that is wrong", "maybe no", "perhaps not, no"];
    expect(checklistLens.match(input("echo hi", sentences.join("\n")))).toBe(0);

    const cramped = "alpha yes\nbeta no\ngamma yes";
    expect(checklistLens.match(input("check.sh", cramped))).toBe(0);
  });

  test("a table with a header is a table, and a listing is a listing", () => {
    const PS = [
      "USER         PID %CPU %MEM    VSZ   RSS TTY",
      "root           1  0.0  0.0  21400 11088 ?        Ss",
      "knoopx   1184489 21.5  2.5 14328856 1696852 ?      Sl",
      "knoopx    396463  0.0  0.0  220652  3172 pts/4    S+",
    ].join("\n");
    expect(checklistLens.match(input("ps aux", PS))).toBe(0);
  });

  test("a row carrying the table's own padding is a table's row, not a name", () => {
    // The words before the verdict are columns of their own, with a header over
    // them: the grid keeps them, a badge on the last word throws them away.
    const table = [
      "name              size  status",
      "terminal          12    ok",
      "play-arrow        8     ok",
      "refresh           30    no",
    ].join("\n");

    expect(checklistLens.match(input("check.sh", table))).toBe(0);
  });

  test("two verdicts are a coincidence and three are a list", () => {
    const two = "alpha   yes\nbeta    no";
    expect(checklistLens.match(input("check.sh", two))).toBe(0);
    expect(
      checklistLens.match(input("check.sh", `${two}\ngamma   yes`)),
    ).toBeGreaterThan(0.55);
  });

  test("a run that stops being a checklist stops being read", () => {
    const mixed = [
      "alpha   yes",
      "beta    no",
      "gamma   yes",
      "a sentence that is not one",
    ].join("\n");
    const read = checklistLens.read(input("check.sh", mixed));
    expect(read?.consumed).toBe(3);
    expect(read?.caption).toBe("3 names · 1 no · 2 ok");
  });
});
