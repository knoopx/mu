import { describe, expect, test } from "bun:test";

import { buildTheme } from "adwaita-gpuix";

import { codeLineBox, ROW_HEIGHT } from "../ui/tokens";
import {
  composerPanelFitHeight,
  composerPanelHeight,
  panelChromeHeight,
  previewAskHeight,
  previewRoomOf,
  type PanelSlots,
} from "./panelHeight";

const t = buildTheme("nightsky", null);

const LIST_SLOTS: PanelSlots = { statusBar: true };
const WINDOW = 1000;

describe("a panel that promises a page", () => {
  test("the page's ask is priced in code lines, not in pointer rows", () => {
    expect(previewAskHeight(t, 32)).toBe(32 * codeLineBox(t));

    expect(codeLineBox(t)).not.toBe(ROW_HEIGHT);
    expect(previewAskHeight(t, 0)).toBe(0);
  });

  test("a three-item shelf still holds the whole page the preview prints", () => {
    const ask = 34;
    const threeRows = 3 * ROW_HEIGHT;
    const height = composerPanelFitHeight(
      t,
      WINDOW,
      Math.max(threeRows, previewAskHeight(t, ask)),
      LIST_SLOTS,
    );

    expect(previewRoomOf(t, height, LIST_SLOTS)).toBeGreaterThanOrEqual(
      ask * codeLineBox(t),
    );
  });

  test("the room is what is left of the band after its chrome, never a row count", () => {
    const height = composerPanelHeight(WINDOW);
    expect(previewRoomOf(t, height, LIST_SLOTS)).toBe(
      height - panelChromeHeight(t, LIST_SLOTS),
    );

    expect(previewRoomOf(t, height, LIST_SLOTS)).not.toBe(3 * ROW_HEIGHT);
  });

  test("a panel with no ask is still fitted to its rows", () => {
    const threeRows = 3 * ROW_HEIGHT;
    const height = composerPanelFitHeight(t, WINDOW, threeRows, LIST_SLOTS);

    expect(height).toBe(panelChromeHeight(t, LIST_SLOTS) + threeRows);
    expect(height).toBeLessThan(composerPanelHeight(WINDOW));
  });

  test("no ask pushes the band past the panel's own ceiling", () => {
    const height = composerPanelFitHeight(
      t,
      WINDOW,
      previewAskHeight(t, 400),
      LIST_SLOTS,
    );

    expect(height).toBe(composerPanelHeight(WINDOW));
    expect(previewRoomOf(t, height, LIST_SLOTS)).toBeLessThan(
      previewAskHeight(t, 400),
    );
  });
});
