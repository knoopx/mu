import { describe, expect, test } from "bun:test";
import { buildTheme } from "adwaita-gpuix";
import { pluginPanelRows, type PluginPanelRow } from "./panelRows";
import { plugins } from "../../../registry";
import { panelInset } from "../composer/chrome";
import {
  figuresColumnWidthOf,
  figuresRunWidthOf,
} from "../composer/panelColumns";
import { proportionalTextWidth } from "../ui/tokens";
import { pluginArming } from "./store";

const figures = (row: PluginPanelRow) => row.figures ?? [];

const counts = (row: PluginPanelRow): string[] =>
  figures(row).map((figure) => figure.text);

const described = (rows: readonly PluginPanelRow[]): string[] =>
  rows.map((row) => row.description ?? "");

describe("the plugin panel's rows", () => {
  test("one row per plugin the build declares, in the registry's order", () => {
    const rows = pluginPanelRows();
    expect(rows.map((row) => row.key)).toEqual(plugins().map((p) => p.name));

    const github = rows.find((row) => row.key === "github")!;
    expect(github.label).toBe("GitHub");

    expect(github.place).toBeUndefined();
    expect(github.caption).toBeUndefined();
    expect(github.description).toBe(
      "Reads a repository, its files, pull requests, issues and commits.",
    );
  });

  test("every row carries the same counts, in the same order, zero and all", () => {
    const rows = pluginPanelRows();
    const glyphs = rows.map((row) =>
      figures(row)
        .map((figure) => figure.icon)
        .join(","),
    );

    expect(new Set(glyphs).size).toBe(1);
    expect(figures(rows[0]!).length).toBe(4);
    const webFetch = rows.find((row) => row.key === "web-fetch")!;
    expect(counts(webFetch)).toEqual(["1", "0", "1", "0"]);
    expect(rows.every((row) => counts(row).every((text) => text !== ""))).toBe(
      true,
    );
  });

  test("a row's counts are one run, and no row asks for a slot of its own", () => {
    const theme = buildTheme("nightsky");
    const rows = pluginPanelRows("", { theme, width: 1280 });

    expect(
      rows.every(
        (row) => (row as { figureSlot?: number }).figureSlot === undefined,
      ),
    ).toBe(true);

    const column = figuresColumnWidthOf(theme, rows);
    expect(column).toBeGreaterThan(0);
    for (const row of rows)
      expect(figuresRunWidthOf(theme, figures(row))).toBeLessThanOrEqual(
        column,
      );
  });

  test("a switched-off row holds its counts at zero", () => {
    const armed = pluginPanelRows().find((row) => row.key === "figures")!;
    expect(armed.picked).toBe(true);
    pluginArming.toggle("figures");
    try {
      const off = pluginPanelRows().find((row) => row.key === "figures")!;
      expect(off.picked).toBe(false);
      expect(counts(off)).toEqual(["0", "0", "0", "0"]);

      expect(off.description).toBe(armed.description);
    } finally {
      pluginArming.toggle("figures");
    }
  });
});

describe("the band the rows are drawn across", () => {
  const t = buildTheme("nightsky");

  const tableWidth = (rows: readonly PluginPanelRow[]): number => {
    const gap = t.control.listRowGap;
    const word = (chars: number): number =>
      proportionalTextWidth(t, chars, t.type.caption);
    const run = figuresColumnWidthOf(t, rows);
    const widths = [
      t.control.compactIconSize +
        gap +
        word(Math.max(...rows.map((row) => row.label.length))),

      ...(rows.some((row) => row.description !== undefined)
        ? [word(Math.max(...described(rows).map((text) => text.length)))]
        : []),

      ...(run > 0 ? [run] : []),

      t.control.compactIconSize + gap,
    ];
    return (
      widths.reduce((sum, width) => sum + width, 0) + (widths.length - 1) * gap
    );
  };

  const fits = (width: number): boolean =>
    tableWidth(pluginPanelRows("", { theme: t, width })) <=
    width - panelInset(t) * 2;

  test("a narrow window keeps its rows inside themselves", () => {
    expect(fits(480)).toBe(true);
    expect(fits(620)).toBe(true);
    expect(fits(900)).toBe(true);
    expect(fits(1440)).toBe(true);
  });

  test("a narrower band keeps a shorter sentence, cut at a word", () => {
    const narrow = pluginPanelRows("", { theme: t, width: 620 });
    const roomy = pluginPanelRows("", { theme: t, width: 1440 });

    const longest = (rows: readonly PluginPanelRow[]): number =>
      Math.max(...described(rows).map((text) => text.length));
    expect(longest(narrow)).toBeLessThan(longest(roomy));
    expect(narrow.every((row) => (row.description ?? "").length > 0)).toBe(
      true,
    );

    const whole = plugins().map((plugin) => plugin.identity.summary);
    const clipped = narrow
      .map((row) => row.description ?? "")
      .filter((text) => text.endsWith("\u2026"));
    expect(clipped.length).toBeGreaterThan(0);
    for (const text of clipped) {
      const kept = text.slice(0, -1);
      expect(whole.some((summary) => summary.startsWith(kept))).toBe(true);
      expect(
        whole
          .filter((summary) => summary.startsWith(kept))
          .every((summary) => summary[kept.length] === " "),
      ).toBe(true);
    }
  });

  test("a band with room prints every plugin's sentence whole", () => {
    const rows = pluginPanelRows("", { theme: t, width: 1440 });
    expect(described(rows)).toEqual(
      plugins().map((plugin) => plugin.identity.summary),
    );
  });

  test("a band too narrow for any clause prints no sentence at all", () => {
    const rows = pluginPanelRows("", { theme: t, width: 300 });
    expect(rows.every((row) => row.description === undefined)).toBe(true);

    expect(rows.every((row) => row.label.length > 0)).toBe(true);
    expect(figures(rows[0]!).length).toBe(4);
  });
});
