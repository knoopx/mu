import { describe, expect, test } from "vitest";

import { createPluginHost } from "../core/lib/plugin/host";
import {
  MARKDOWN_EDIT_TOOL,
  MARKDOWN_PLUGIN,
  MARKDOWN_WRITE_TOOL,
} from "./constants";
import { markdownPlugin } from "./plugin";

const host = createPluginHost([markdownPlugin]);

describe("the markdown plugin's registration", () => {
  test("the rows are counted against the plugin, as the plugins panel reads them", () => {
    const figures = host.contributionsFor(MARKDOWN_PLUGIN);

    expect(figures.rows).toEqual([MARKDOWN_PLUGIN]);
    expect(figures.commands).toEqual([]);
    expect(figures.extensions).toBe(0);
  });

  test("a document call's row is owned by this plugin, whatever the answer says", () => {
    const surface = host.slots.rows.find(
      (entry) => entry.key === MARKDOWN_PLUGIN,
    );
    if (surface === undefined) throw new Error("the plugin registered no rows");

    expect(surface.owns(MARKDOWN_WRITE_TOOL)).toBe(true);
    expect(surface.owns(MARKDOWN_EDIT_TOOL)).toBe(true);
    expect(surface.owns("write")).toBe(false);
  });
});
