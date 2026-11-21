import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import { ink, logScene, plates } from "../../../../test/stage/log";
import { METER_RULE_HEIGHT, METER_TRACK_WIDTH } from "../../core/lib/ui/tokens";
import { CODE_COMPLEXITY_TOOL } from "../constants";
import {
  QUALITY_COMPLEXITY_ITEM,
  QUALITY_DUPES_ITEM,
} from "../../../../test/fixtures/quality";

afterEach(releaseAll);

describe("the survey of a project", () => {
  test("its header says how many findings the survey counted, and counts none of the rest", async () => {
    const screen = await logScene({ items: [QUALITY_COMPLEXITY_ITEM] });
    const header = screen.ink("(cwd) · 38 functions over threshold");

    expect(header.text).toContain("38 functions over threshold");

    expect(screen.mentions("more not shown")).toBe(0);
  });

  test("one chip per figure, so a wide chip cannot be eaten by the header's clip", async () => {
    const screen = await logScene({ items: [QUALITY_COMPLEXITY_ITEM] });

    expect(screen.says("crap 30")).toBe(false);
    expect(screen.says("CC 20 · cognitive 15 · CRAP 30")).toBe(false);
    expect(screen.countOf("20")).toBe(1);
    expect(screen.countOf("15")).toBe(1);
    expect(screen.countOf("30")).toBe(1);
  });

  test("its chips are the figures it judged by, never the binary that answered", async () => {
    const screen = await logScene({ items: [QUALITY_COMPLEXITY_ITEM] });

    expect(screen.says("fallow")).toBe(false);
    expect(screen.says("3.40.0")).toBe(false);

    const head = screen.ink(CODE_COMPLEXITY_TOOL);
    const lead = screen.ink("guardrailPanelRows");
    const figure = screen.ink("2196");
    expect(figure.height).toBeLessThan(head.height);
    expect(figure.height).toBeLessThanOrEqual(lead.height);
  });

  test("each finding is one row: where, what, and how bad", async () => {
    const screen = await logScene({ items: [QUALITY_COMPLEXITY_ITEM] });
    expect(screen.says("onKey")).toBe(true);
    expect(screen.says("src/plugins/core/hooks/useSessionTree.ts")).toBe(true);
    expect(screen.says("CC 18 · cog 10 · CRAP 342 · 41 ln")).toBe(true);

    const severities = ink(screen).filter((entry) =>
      ["high", "moderate"].includes(entry.text),
    );
    expect(severities.length).toBeGreaterThanOrEqual(3);
    for (const cell of severities)
      expect(cell.x + cell.width).toBeCloseTo(
        severities[0]!.x + severities[0]!.width,
        0,
      );
  });

  test("the state pill leads the figures a row trails, ahead of the score bar", async () => {
    const screen = await logScene({ items: [QUALITY_COMPLEXITY_ITEM] });
    const figures = screen.ink("CC 18 · cog 10 · CRAP 342 · 41 ln");
    const pills = ink(screen).filter((entry) =>
      ["high", "moderate"].includes(entry.text),
    );
    expect(pills.length).toBeGreaterThanOrEqual(3);

    const bars = plates(screen).filter(
      (plate) => plate.height === METER_RULE_HEIGHT,
    );
    expect(bars.length).toBeGreaterThan(0);
    for (const pill of pills) {
      const row = bars.filter((bar) => Math.abs(bar.y - pill.y) < pill.height);
      expect(row.length).toBeGreaterThan(0);
      const bar = Math.min(...row.map((plate) => plate.x));

      expect(pill.x + pill.width).toBeLessThan(bar);
      expect(bar + METER_TRACK_WIDTH).toBeLessThanOrEqual(figures.x);
    }
  });

  test("a row's title stands at the table's measure, not at the head's", async () => {
    const screen = await logScene({ items: [QUALITY_COMPLEXITY_ITEM] });
    const head = screen.ink(CODE_COMPLEXITY_TOOL);
    const lead = screen.ink("guardrailPanelRows");
    const detail = screen.ink("src/plugins/guardrails/lib/panelRows.ts");

    expect(lead.height).toBeLessThanOrEqual(head.height + 2);

    expect(lead.height).toBeGreaterThan(detail.height);
  });

  test("a clone group names every place the clone sits", async () => {
    const screen = await logScene({ items: [QUALITY_DUPES_ITEM] });
    const header = screen.ink("(cwd) · 2 clone groups");
    expect(header.text).toContain("1.36% duplicated");
    expect(header.text).not.toContain("not shown");
    expect(screen.says("71 lines × 2 instances")).toBe(true);
    expect(screen.says("412 tokens · spread 4")).toBe(true);

    expect(
      screen.says(
        "src/plugins/code-quality/components/QualityRows.tsx:119-164",
      ),
    ).toBe(true);
    expect(screen.says("src/plugins/vcs/components/VcsRows.tsx:131-201")).toBe(
      true,
    );

    expect(screen.countOf("208 tokens · spread 4 · extractable")).toBe(1);
    expect(screen.countOf("412 tokens · spread 4")).toBe(1);
  });
});
