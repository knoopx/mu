import {
  BROWSER_HISTORY_TOOL,
  BROWSER_TABS_TOOL,
} from "../../src/plugins/browser/constants";
import { answerOf } from "../../src/plugins/browser/lib/answer";
import type { BrowserFigure } from "../../src/plugins/browser/types";
import { toolCallFixture, type ToolFixture } from "./tool";

const figure = (over: Partial<BrowserFigure>): BrowserFigure => ({
  action: "tabs",
  status: "ok",
  browser: "Firefox",
  tabs: [],
  pages: [],
  bookmarks: [],
  history: [],
  total: 0,
  omitted: 0,
  opened: 0,
  closed: 0,
  window: "",
  tab: "",
  url: "",
  expression: "",
  value: "",
  path: "",
  bytes: 0,
  query: "",
  limit: 20,
  profile: "default",
  database: "",
  error: "",
  elapsedMs: 420,
  ...over,
});

export const TABS_FIGURE = figure({
  tabs: [
    {
      id: "t1",
      window: 1,
      title: "adwaita-gpuix — GPUIX widgets, drawn by the GPU",
      url: "https://gpuix.dev/widgets",
      playing: false,
      muted: true,
      active: true,
    },
    {
      id: "t2",
      window: 1,
      title: "Pull request #412 · tables that keep their column widths",
      url: "https://github.com/luisgpuix/adwaita/pull/412",
      playing: false,
      muted: false,
      active: false,
    },
    {
      id: "t3",
      window: 2,
      title: "Radio 4 — live",
      url: "https://www.bbc.co.uk/sounds/play/live:bbc_radio_fourfm",
      playing: true,
      muted: false,
      active: true,
    },
    {
      id: "t4",
      window: 2,
      title: "gpuix/native — the renderer's own calls",
      url: "https://gpuix.dev/native",
      playing: false,
      muted: false,
      active: false,
    },
    {
      id: "t5",
      window: 2,
      title: "Issues · luisgpuix/adwaita",
      url: "https://github.com/luisgpuix/adwaita/issues?q=is%3Aopen+sort%3Aupdated",
      playing: false,
      muted: false,
      active: false,
    },
    {
      id: "t6",
      window: 1,
      title: "Open Food Facts — Nutri-Score",
      url: "https://world.openfoodfacts.org/label/nutri-score",
      playing: false,
      muted: true,
      active: false,
    },
    {
      id: "t7",
      window: 1,
      title: "Nightsky · mu",
      url: "https://mu.gpuix.dev/releases/nightsky",
      playing: false,
      muted: false,
      active: false,
    },
  ],
  total: 7,
});

export const HISTORY_FIGURE = figure({
  action: "history",
  query: "gpuix",
  history: [
    {
      url: "https://gpuix.dev/docs/react",
      title: "Rendering — GPUIX React",
      lastVisited: "2026-11-15T09:41:00.000Z",
      visits: 12,
    },
    {
      url: "https://gpuix.dev/widgets/table",
      title: "Table — GPUIX widgets",
      lastVisited: "2026-11-14T18:02:00.000Z",
      visits: 5,
    },
    {
      url: "https://github.com/luisgpuix/adwaita",
      title: "adwaita-gpuix",
      lastVisited: "2026-11-12T11:20:00.000Z",
      visits: 31,
    },
    {
      url: "https://gpuix.dev/native",
      title: "gpuix/native — the renderer's own calls",
      lastVisited: "2026-11-11T15:47:00.000Z",
      visits: 8,
    },
    {
      url: "https://gpuix.dev/widgets/card",
      title: "Card — GPUIX widgets",
      lastVisited: "2026-11-09T08:12:00.000Z",
      visits: 4,
    },
    {
      url: "https://gpuix.dev/docs/testing",
      title: "Testing a screen — GPUIX React",
      lastVisited: "2026-11-08T19:36:00.000Z",
      visits: 17,
    },
  ],
  total: 7,
});

export const TABS_ITEM: ToolFixture = toolCallFixture(
  "call-browser-tabs",
  BROWSER_TABS_TOOL,
  {},
  "ok",
  answerOf(TABS_FIGURE),
  { details: TABS_FIGURE },
);

export const HISTORY_ITEM: ToolFixture = toolCallFixture(
  "call-browser-history",
  BROWSER_HISTORY_TOOL,
  { query: "gpuix" },
  "ok",
  answerOf(HISTORY_FIGURE),
  { details: HISTORY_FIGURE },
);
