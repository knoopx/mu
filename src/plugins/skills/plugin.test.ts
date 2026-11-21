import { describe, expect, test } from "bun:test";

import "../registry";
import { createPluginHost } from "../core/lib/plugin/host";
import {
  SKILLS_FORGET_TOOL,
  SKILLS_GRAPH_TOOL,
  SKILLS_ICON,
  SKILLS_LIST_TOOL,
  SKILLS_PLUGIN,
  SKILLS_READ_TOOL,
  SKILLS_SEARCH_TOOL,
  SKILLS_WRITE_TOOL,
} from "./constants";
import { skillsPlugin } from "./plugin";
import { SKILL_TOOL_NAMES } from "./types";

describe("the skills plugin's registration", () => {
  const host = createPluginHost([skillsPlugin]);

  test("it registers the shelf's list, searcher, reader, graph, writer and dropper", () => {
    expect(host.slots.tools.map((tool) => tool.name)).toEqual([
      SKILLS_LIST_TOOL,
      SKILLS_SEARCH_TOOL,
      SKILLS_READ_TOOL,
      SKILLS_GRAPH_TOOL,
      SKILLS_WRITE_TOOL,
      SKILLS_FORGET_TOOL,
    ]);
    expect(SKILL_TOOL_NAMES).toEqual([
      SKILLS_LIST_TOOL,
      SKILLS_SEARCH_TOOL,
      SKILLS_READ_TOOL,
      SKILLS_GRAPH_TOOL,
      SKILLS_WRITE_TOOL,
      SKILLS_FORGET_TOOL,
    ]);
  });

  test("all six are core, because a page has to be findable before any group is opened", () => {
    for (const tool of host.slots.tools) {
      expect(tool.toolsets ?? []).toEqual([]);

      expect(host.slots.toolIcons.get(tool.name)).toBe(SKILLS_ICON);
    }
    expect(host.slots.toolsets.size).toBe(0);
  });

  test("one extension carries the index, and that is its whole effect on the session", () => {
    expect(host.slots.extensions).toHaveLength(1);
    expect(host.contributionsFor(SKILLS_PLUGIN).extensions).toBe(1);
  });

  test("the plugin ships no page of its own, and owns no name", () => {
    expect(host.slots.skills).toEqual([]);
    expect(host.contributionsFor(SKILLS_PLUGIN).skills).toEqual([]);
    expect(host.contributionsFor(SKILLS_PLUGIN).tools).toHaveLength(6);
  });
});
