import { describe, expect, test } from "bun:test";
import { buildNightskyTheme } from "adwaita-gpuix";
import type {
  ComposerPanelRow,
  ComposerRowFigure,
} from "../../components/composer/Composer";
import {
  figureWidthOf,
  figuresColumnWidthOf,
  figuresRunWidthOf,
  panelListWidthOf,
} from "./panelColumns";

const t = buildNightskyTheme();

const figure = (
  icon: string,
  text: string,
  over: object = {},
): ComposerRowFigure => ({ icon, text, ...over }) as ComposerRowFigure;

const option = (
  label: string,
  figures: ComposerRowFigure[],
): ComposerPanelRow =>
  ({
    kind: "option",
    key: label,
    label,
    icon: "article",
    figures,
  }) as ComposerPanelRow;

const READS = figure("visibility", "4");
const AGE = figure("history", "1h");
const TIES = figure("hub", "2");

describe("a row's figures, standing as one run", () => {
  test("a figure is a glyph and its own words, so a longer text costs more", () => {
    const short = figureWidthOf(t, figure("visibility", "4"));
    const long = figureWidthOf(t, figure("visibility", "1240"));

    expect(long).toBeGreaterThan(short);
  });

  test("the run is the figures of that row and nothing else", () => {
    const one = figuresRunWidthOf(t, [AGE]);
    const two = figuresRunWidthOf(t, [TIES, AGE]);

    expect(one).toBeGreaterThan(0);
    expect(two).toBeGreaterThan(one);
  });

  test("a row missing a figure does not pay for it", () => {
    const full = figuresRunWidthOf(t, [READS, TIES, AGE]);
    const spare = figuresRunWidthOf(t, [READS, AGE]);

    expect(full - spare).toBe(figureWidthOf(t, TIES) + t.control.listRowGap);
  });

  test("no figures at all cost no column", () => {
    expect(figuresRunWidthOf(t, [])).toBe(0);
    expect(figuresColumnWidthOf(t, [option("plain", [])])).toBe(0);
  });
});

describe("the one column a list gives its figures", () => {
  test("the column is as wide as the widest run in the list", () => {
    const rows = [
      option("kept", [READS, TIES, AGE]),
      option("shipped", [TIES]),
    ];

    expect(figuresColumnWidthOf(t, rows)).toBe(
      figuresRunWidthOf(t, [READS, TIES, AGE]),
    );
  });

  test("every row stands in that same column, so the runs share one edge", () => {
    const rows = [
      option("kept", [READS, TIES, AGE]),
      option("shipped", [TIES]),
    ];
    const column = figuresColumnWidthOf(t, rows);

    for (const row of rows) {
      const figures = row.kind === "option" ? (row.figures ?? []) : [];
      expect(figuresRunWidthOf(t, figures)).toBeLessThanOrEqual(column);
    }
  });
});

describe("the width a list pane is fitted to", () => {
  const shelf = (names: readonly string[]): ComposerPanelRow[] =>
    names.map((name) => option(name, [READS, AGE, TIES]));

  test("a short list of names is not a wide column", () => {
    const fitted = panelListWidthOf(t, shelf(["memory", "pi-records"]));

    expect(fitted).toBeLessThan(380);

    expect(fitted).toBeGreaterThanOrEqual(t.control.sidebarWidth);
  });

  test("a wider name grows the pane by the room the name needs", () => {
    const short = panelListWidthOf(t, shelf(["memory"]));
    const long = panelListWidthOf(
      t,
      shelf(["memory", "deploy-the-release-candidate"]),
    );

    expect(long).toBeGreaterThan(short);
  });

  test("a wider run grows the pane by the room the run needs", () => {
    const wide = figure("visibility", "1240");
    const small = panelListWidthOf(t, [
      option("deploy-the-release-candidate", [AGE]),
    ]);
    const bigger = panelListWidthOf(t, [
      option("deploy-the-release-candidate", [wide, AGE]),
    ]);

    expect(bigger - small).toBe(figureWidthOf(t, wide) + t.control.listRowGap);
  });

  test("a list with no figures pays for no figures column", () => {
    const bare = panelListWidthOf(t, [
      option("deploy-the-release-candidate", []),
      option("rotate-the-deploy-keys-monthly", []),
    ]);
    const withFigures = panelListWidthOf(t, [
      option("deploy-the-release-candidate", [AGE]),
      option("rotate-the-deploy-keys-monthly", [AGE]),
    ]);

    expect(withFigures - bare).toBe(
      figuresRunWidthOf(t, [AGE]) + t.control.listRowGap,
    );
  });

  test("a band too narrow for the list still fits the band", () => {
    const fitted = panelListWidthOf(
      t,
      shelf(["a-very-long-plugin-title-here"]),
      {
        band: 320,
      },
    );

    expect(fitted).toBeLessThanOrEqual(320);
  });
});
