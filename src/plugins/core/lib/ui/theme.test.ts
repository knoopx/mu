import { describe, expect, test } from "bun:test";

import { SCHEMES, buildTheme, type AccentKey } from "adwaita-gpuix";

import {
  bandFill,
  bandRuleInk,
  buildNativeTheme,
  panelCursorFill,
  patchHeaderFill,
  categoryRamp,
  composerFill,
  figureChipFill,
  figureChipHoverFill,
  paneFill,
  plateOver,
  rowActiveFill,
  rowHoverFill,
  seriesRamp,
  userBandFill,
} from "./theme";

function levelsApart(a: string, b: string): number {
  const chan = (hex: string) =>
    [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [ar, ag, ab] = chan(a);
  const [br, bg, bb] = chan(b);
  return Math.max(Math.abs(ar - br), Math.abs(ag - bg), Math.abs(ab - bb));
}

function lightnessOf(hex: string): number {
  const chan = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  return (Math.max(...chan) + Math.min(...chan)) / 2;
}

function laidOn(color: string, surface: string): string {
  const wash =
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*(?:,\s*(\d+(?:\.\d+)?)\s*)?\)/i.exec(
      color,
    );
  if (wash === null) return color;
  const alpha = wash[4] === undefined ? 1 : Number(wash[4]);
  const chan = (at: number, over: number) =>
    Math.round(over * alpha + at * (1 - alpha))
      .toString(16)
      .padStart(2, "0");
  const [sr, sg, sb] = [1, 3, 5].map((at) =>
    parseInt(surface.slice(at, at + 2), 16),
  );
  return `#${chan(sr, Number(wash[1]))}${chan(sg, Number(wash[2]))}${chan(sb, Number(wash[3]))}`;
}

function channelOrder(hex: string): string {
  const chan = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return ["r", "g", "b"]
    .map((name, at) => [name, chan[at]] as const)
    .sort((p, q) => q[1] - p[1])
    .map(([name]) => name)
    .join("");
}

const PLATE_MIN_STAND = 15;

const PLATE_SLAB_STAND = 28;

describe("a plate and the page it stands on", () => {
  test("the plate is never the page, in any scheme", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(
        levelsApart(figureChipFill(t), paneFill(t)),
      ).toBeGreaterThanOrEqual(PLATE_MIN_STAND);
    }
  });

  test("the surface role a plate would naively take IS the page in nightsky", () => {
    const t = buildTheme("nightsky", null);
    expect(t.color.surface.raised).toBe(paneFill(t));
    expect(figureChipFill(t)).not.toBe(paneFill(t));
  });

  test("the plate is the page with ink in it, not a hue borrowed from the accent", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(channelOrder(figureChipFill(t))).toBe(channelOrder(paneFill(t)));
      expect(channelOrder(figureChipHoverFill(t))).toBe(
        channelOrder(paneFill(t)),
      );
    }
  });

  test("a plate the reader can press rises under the pointer", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const rest = figureChipFill(t);
      const press = figureChipHoverFill(t);
      expect(press).not.toBe(rest);
      expect(levelsApart(press, paneFill(t))).toBeGreaterThan(
        levelsApart(rest, paneFill(t)),
      );
    }
  });

  test("the plate is measured off whatever surface it is given", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      for (const page of [
        t.color.surface.view,
        t.color.surface.card,
        paneFill(t),
      ]) {
        expect(levelsApart(plateOver(t, page), page)).toBeGreaterThanOrEqual(
          PLATE_MIN_STAND,
        );
      }
    }
  });
});

const CHIP_OVER_BAND_MIN_STAND = 8;

const SHEET_MIN_STAND = 10;

const WELL_MIN_SINK = 0.03;
const WELL_MAX_SINK = 0.09;

const ACCENT_TO_TRY: (AccentKey | null)[] = [null, "red", "teal"];

describe("the log's big plate", () => {
  test("a tool's band is not the page it stands on, in any scheme", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(levelsApart(bandFill(t), paneFill(t))).toBeGreaterThanOrEqual(
        SHEET_MIN_STAND,
      );
    }
  });

  test("the answer's plate is a well: it sits BELOW the page, in every scheme", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const sink = lightnessOf(paneFill(t)) - lightnessOf(bandFill(t));
      expect(
        sink,
        `${scheme}: the answer's card is raised off the page, not set into it`,
      ).toBeGreaterThanOrEqual(WELL_MIN_SINK);
      expect(
        sink,
        `${scheme}: the well is a pit, not a plate`,
      ).toBeLessThanOrEqual(WELL_MAX_SINK);
    }
  });

  test("one well for every scheme — the same step down in nightsky, dark and light", () => {
    const sinks = SCHEMES.map((scheme) => {
      const t = buildTheme(scheme, null);
      return lightnessOf(paneFill(t)) - lightnessOf(bandFill(t));
    });
    expect(Math.max(...sinks) - Math.min(...sinks)).toBeLessThan(0.005);
  });

  test("a quoted block is flattened onto the well, not a second plate inside it", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(
        buildNativeTheme(t).codeWash,
        `${scheme}: the wash left the band`,
      ).toBe(bandFill(t));
    }
  });

  test("a patch's header band sinks below the well it is painted on", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const sink = lightnessOf(bandFill(t)) - lightnessOf(patchHeaderFill(t));
      expect(
        sink,
        `${scheme}: the patch header stands proud of the plate it is drawn on`,
      ).toBeGreaterThanOrEqual(WELL_MIN_SINK);
      expect(
        sink,
        `${scheme}: the header band is a pit, not a band`,
      ).toBeLessThanOrEqual(WELL_MAX_SINK);
    }
  });

  test("one header step for every scheme — it sinks in nightsky, dark and light", () => {
    const sinks = SCHEMES.map((scheme) => {
      const t = buildTheme(scheme, null);
      return lightnessOf(bandFill(t)) - lightnessOf(patchHeaderFill(t));
    });
    expect(Math.max(...sinks) - Math.min(...sinks)).toBeLessThan(0.005);
  });

  test("a patch's header is never the page, and never the loudest band", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const well = lightnessOf(bandFill(t));
      const band = patchHeaderFill(t);
      expect(
        levelsApart(band, paneFill(t)),
        `${scheme}: the header is a strip of the page`,
      ).toBeGreaterThanOrEqual(SHEET_MIN_STAND);
      for (const tint of [
        t.color.functional.successTint,
        t.color.functional.destructiveTint,
      ]) {
        expect(
          Math.abs(lightnessOf(band) - well),
          `${scheme}: the header outshouts a tinted row`,
        ).toBeLessThan(Math.abs(lightnessOf(laidOn(tint, bandFill(t))) - well));
      }
    }
  });

  test("the card role a band would naively take IS the page in light", () => {
    const t = buildTheme("light", null);
    expect(t.color.surface.card).toBe(paneFill(t));
    expect(bandFill(t)).not.toBe(paneFill(t));
  });

  test("a block the log quotes stands out of the page it is set into", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const wash = buildNativeTheme(t).codeWash;
      expect(wash, `${scheme}: the theme answers no code wash`).toBeDefined();
      expect(levelsApart(wash!, paneFill(t))).toBeGreaterThanOrEqual(
        SHEET_MIN_STAND,
      );
    }
  });

  test("a chip laid on a band still has a plate of its own", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(
        levelsApart(figureChipFill(t), bandFill(t)),
      ).toBeGreaterThanOrEqual(CHIP_OVER_BAND_MIN_STAND);
    }
  });

  test("the palette's hover role is too close to the plate to light a row up", () => {
    const t = buildTheme("light", null);
    expect(levelsApart(t.color.surface.hover, bandFill(t))).toBeLessThan(
      levelsApart(rowHoverFill(t), bandFill(t)),
    );
    expect(levelsApart(rowHoverFill(t), bandFill(t))).toBeGreaterThanOrEqual(
      PLATE_MIN_STAND,
    );
  });

  test("the reader's own plate stands a rung above the answer's", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(levelsApart(userBandFill(t), paneFill(t))).toBeGreaterThan(
        levelsApart(bandFill(t), paneFill(t)),
      );
      expect(levelsApart(userBandFill(t), paneFill(t))).toBeGreaterThanOrEqual(
        PLATE_MIN_STAND,
      );
    }
  });

  test("the reader's plate is the page with the accent in it, not the page with ink", () => {
    for (const scheme of SCHEMES) {
      for (const accent of ACCENT_TO_TRY) {
        const t = buildTheme(scheme, accent);
        const page = paneFill(t);
        const plate = userBandFill(t);
        const accentBase = t.color.accent.base;
        expect(
          levelsApart(plate, accentBase),
          `${scheme}/${String(accent)}: the reader's plate does not wear the accent`,
        ).toBeLessThan(levelsApart(page, accentBase));
      }
    }
  });

  test("the reader's plate is a rung, not the accent's wash role", () => {
    const stands: number[] = [];
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(
        String(t.color.accent.tint),
        `${scheme}: accent.tint is a hex now`,
      ).toMatch(/^rgba\(/);
      const stand = levelsApart(userBandFill(t), paneFill(t));
      stands.push(stand);
      expect(
        stand,
        `${scheme}: the reader's plate is a smudge`,
      ).toBeGreaterThanOrEqual(PLATE_MIN_STAND);
      expect(
        stand,
        `${scheme}: the reader's plate is a slab the text has to fight`,
      ).toBeLessThanOrEqual(PLATE_SLAB_STAND);
    }

    expect(Math.max(...stands) - Math.min(...stands)).toBeLessThan(
      PLATE_MIN_STAND,
    );
  });
});

function hueOf(hex: string): number {
  const chan = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const [r, g, b] = chan;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const span = max - min;
  if (span === 0) return -1;
  const since =
    max === r
      ? ((g - b) / span) % 6
      : max === g
        ? (b - r) / span + 2
        : (r - g) / span + 4;
  return ((since + 6) % 6) * 60;
}

function hueGap(a: string, b: string): number {
  const apart = Math.abs(hueOf(a) - hueOf(b));
  return Math.min(apart, 360 - apart);
}

function stand(a: string, b: string): number {
  const lum = (hex: string): number =>
    [1, 3, 5]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, at) => sum + [0.2126, 0.7152, 0.0722][at] * v, 0);
  const [high, low] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (high + 0.05) / (low + 0.05);
}

describe("the ramp a grid of categories wears", () => {
  const MIN_HUE_GAP = 30;

  const MIN_STAND = 2.8;

  test("a chart's series stand apart by hue, in every scheme", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const series = seriesRamp(t, 3);
      for (const [at, ink] of series.entries()) {
        for (const [other, theirs] of series.entries()) {
          if (other <= at) continue;
          expect(
            hueGap(ink, theirs),
            `${scheme}: series ${String(at)} and ${String(other)} sit ${String(
              Math.round(hueGap(ink, theirs)),
            )}° apart on the wheel, and two lines of one hue read as one series`,
          ).toBeGreaterThanOrEqual(MIN_HUE_GAP);
        }
      }
    }
  });

  test("categories are told apart by hue, in every scheme", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      for (const count of [2, 3, 4, 6, 8]) {
        const kinds = categoryRamp(t, count);
        expect(kinds.length).toBe(count);
        for (const [at, ink] of kinds.entries()) {
          for (const [other, theirs] of kinds.entries()) {
            if (other <= at) continue;
            expect(
              hueGap(ink, theirs),
              `${scheme}: category ${String(at)} and ${String(other)} sit ${String(
                Math.round(hueGap(ink, theirs)),
              )}° apart on the wheel, which reads as one kind`,
            ).toBeGreaterThanOrEqual(MIN_HUE_GAP);
          }
        }
      }
    }
  });

  test("the first category wears the accent's own hue", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(hueGap(categoryRamp(t, 3)[0], t.color.accent.base)).toBeLessThan(
        2,
      );
    }
  });

  test("no category sinks into the pane it is drawn on", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const page = paneFill(t);
      for (const ink of categoryRamp(t, 8))
        expect(stand(ink, page)).toBeGreaterThanOrEqual(MIN_STAND);
    }
  });

  test("the ramp is fixed, and never cycles through a shorter one", () => {
    const t = buildTheme("nightsky", null);
    const eight = categoryRamp(t, 8);
    expect(new Set(eight).size).toBe(8);
    expect(categoryRamp(t, 0)).toEqual([]);
  });
});

describe("the composer's sheet and the rows that light up on it", () => {
  test("the sheet the draft is typed into is not the page, in any scheme", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(levelsApart(composerFill(t), paneFill(t))).toBeGreaterThanOrEqual(
        SHEET_MIN_STAND,
      );
    }
  });

  test("the composer's sheet is a well too, and wears the card's own colour", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const sink = lightnessOf(paneFill(t)) - lightnessOf(composerFill(t));
      expect(
        sink,
        `${scheme}: the composer stands proud of the page, not into it`,
      ).toBeGreaterThanOrEqual(WELL_MIN_SINK);
      expect(
        sink,
        `${scheme}: the field is a pit, not a plate`,
      ).toBeLessThanOrEqual(WELL_MAX_SINK);
      expect(
        composerFill(t),
        `${scheme}: sheet and card are not one plate`,
      ).toBe(bandFill(t));
    }
  });

  test("the view role a composer would naively take IS the page in light", () => {
    const t = buildTheme("light", null);
    expect(t.color.surface.view).toBe(paneFill(t));
    expect(composerFill(t)).not.toBe(paneFill(t));
  });

  test("the row under the cursor stands a rung above the hover rung", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      expect(
        levelsApart(rowActiveFill(t), rowHoverFill(t)),
      ).toBeGreaterThanOrEqual(CHIP_OVER_BAND_MIN_STAND);
    }
  });
});

const QUIET_CURSOR_MIN_STAND = 12;

const QUIET_CURSOR_MAX_STAND = 22;

const HOVER_OVER_QUIET = 6;

const NEUTRAL_MAX_RATIO = 1.5;

describe("the plate a panel's cursor stands on", () => {
  test("a resting cursor lifts the band a little, and stays under the pointer's rung", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const band = composerFill(t);
      const stand = levelsApart(panelCursorFill(t, false), band);
      expect(
        stand,
        `${scheme}: the resting cursor has no background of its own`,
      ).toBeGreaterThanOrEqual(QUIET_CURSOR_MIN_STAND);
      expect(
        stand,
        `${scheme}: the resting cursor competes with the accent plate`,
      ).toBeLessThanOrEqual(QUIET_CURSOR_MAX_STAND);
      expect(
        levelsApart(rowHoverFill(t), band) - stand,
        `${scheme}: a hovered row no longer stands above the resting cursor`,
      ).toBeGreaterThanOrEqual(HOVER_OVER_QUIET);
      expect(
        stand,
        `${scheme}: the resting cursor wears the log's pick rung`,
      ).toBeLessThan(levelsApart(rowActiveFill(t), band));
      const [loudest, , quietest] = channelMoves(
        panelCursorFill(t, false),
        band,
      );
      expect(
        loudest,
        `${scheme}: the resting cursor wears a hue and reads as a selection`,
      ).toBeLessThanOrEqual(quietest * NEUTRAL_MAX_RATIO);
      expect(
        panelCursorFill(t, true),
        `${scheme}: the list with the keyboard stopped wearing the accent`,
      ).toBe(t.color.accent.tint);
    }
  });

  test("the palette's selection role answers two questions at once", () => {
    const nightsky = buildTheme("nightsky", null);
    const [loudest, , quietest] = channelMoves(
      nightsky.color.selection.muted,
      composerFill(nightsky),
    );
    expect(
      loudest,
      "nightsky: the role stopped being a stripe of purple",
    ).toBeGreaterThan(quietest * NEUTRAL_MAX_RATIO);
    const light = buildTheme("light", null);
    expect(
      levelsApart(light.color.selection.muted, composerFill(light)),
      "light: the role stopped being a smudge",
    ).toBeLessThan(PLATE_MIN_STAND);
  });
});

const RULE_MIN_STAND = 12;

const RULE_MAX_STAND = 28;

function channelMoves(a: string, b: string): number[] {
  const chan = (hex: string) =>
    [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [ar, ag, ab] = chan(a);
  const [br, bg, bb] = chan(b);
  return [Math.abs(ar - br), Math.abs(ag - bg), Math.abs(ab - bb)].sort(
    (p, q) => q - p,
  );
}

describe("a rule and the surface it divides", () => {
  test("a panel's rule stands one rung over its band, in every scheme", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const stand = levelsApart(bandRuleInk(t), composerFill(t));
      expect(stand).toBeGreaterThanOrEqual(RULE_MIN_STAND);
      expect(stand).toBeLessThanOrEqual(RULE_MAX_STAND);
    }
  });

  test("the rule lifts every channel of the band, so it keeps the band's colour", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const [most, , least] = channelMoves(bandRuleInk(t), composerFill(t));
      expect(most).toBeLessThanOrEqual(least * 2 + 3);
    }
  });

  test("the palette rung the rule used to wear is a stripe on a band, and too heavy in light", () => {
    const nightsky = buildTheme("nightsky", null);
    const [most, , least] = channelMoves(
      nightsky.color.divider.default,
      composerFill(nightsky),
    );
    expect(most).toBeGreaterThan(least * 2 + 3);

    const light = buildTheme("light", null);
    expect(
      levelsApart(light.color.divider.default, composerFill(light)),
    ).toBeGreaterThan(RULE_MAX_STAND);
  });

  test("a tinted band takes its rule's height from the sheet and its hue from the tone", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const sheet = composerFill(t);
      for (const tone of ["awaiting", "confirm"] as const) {
        expect(bandRuleInk(t, tone)).not.toBe(bandRuleInk(t));
        expect(bandRuleInk(t, tone)).not.toBe(sheet);
      }
    }
  });
});

describe("the measure a block of prose is set at", () => {
  test("a band's prose stands at the measure the band's rows print at", () => {
    for (const scheme of SCHEMES) {
      const t = buildTheme(scheme, null);
      const page = buildNativeTheme(t, "idle", "page").metrics!;
      const band = buildNativeTheme(t, "idle", "band").metrics!;

      expect(
        band.mdTextSize,
        `${scheme}: the band's prose left the panel's measure`,
      ).toBe(t.type.caption);

      expect(page.mdTextSize).toBe(t.type.body);
      expect(band.mdLineHeight!).toBeLessThan(page.mdLineHeight!);

      const bandHeads = band.mdHeadingSizes!;
      const bandHeadLines = band.mdHeadingLineHeights!;
      const pageHeads = page.mdHeadingSizes!;
      expect(bandHeads[0]!).toBeLessThanOrEqual(t.type.title4);
      bandHeads.forEach((size, at) => {
        expect(bandHeadLines[at]!).toBeGreaterThanOrEqual(size);
        expect(size).toBeLessThanOrEqual(pageHeads[at]!);
      });

      expect(band.mdBlockGap!).toBeLessThan(page.mdBlockGap!);
      expect(band.diffTextSize).toBe(page.diffTextSize);
      expect(band.codeTextSize).toBe(page.codeTextSize);
    }
  });

  test("one theme object per scale, kept", () => {
    const t = buildTheme(SCHEMES[0]!, null);
    expect(buildNativeTheme(t, "idle", "band")).toBe(
      buildNativeTheme(t, "idle", "band"),
    );
    expect(buildNativeTheme(t, "idle", "page")).toBe(
      buildNativeTheme(t, "idle", "page"),
    );
    expect(buildNativeTheme(t, "idle", "band")).not.toBe(
      buildNativeTheme(t, "idle", "page"),
    );

    expect(buildNativeTheme(t)).toBe(buildNativeTheme(t, "idle", "page"));
  });
});
