import { describe, expect, test } from "bun:test";

import "../registry";
import { createPluginHost } from "../core/lib/plugin/host";
import { interactionPlugin } from "./plugin";
import { ASK_TOOL_NAME } from "./constants";

const HOST_FOR_TEST = createPluginHost([interactionPlugin]);

describe("the interaction plugin's registration", () => {
  test("it registers the one tool, on the name a guardrail rule points at", () => {
    expect(HOST_FOR_TEST.slots.tools.map((tool) => tool.name)).toEqual([
      ASK_TOOL_NAME,
    ]);
  });

  test("the tool names no toolset, so it is core and declared with every request", () => {
    const [tool] = HOST_FOR_TEST.slots.tools;

    expect(tool.toolsets).toBeUndefined();

    expect(HOST_FOR_TEST.slots.toolsets.size).toBe(0);
    expect(tool.exposure).toBeUndefined();
  });

  test("its calls are drawn by this plugin's rows", () => {
    const surfaces = HOST_FOR_TEST.slots.rows.filter((surface) =>
      surface.owns(ASK_TOOL_NAME),
    );

    expect(surfaces.map((surface) => surface.key)).toEqual(["ask"]);
  });
});
