import { describe, expect, test } from "vitest";

import "../registry";
import { createPluginHost } from "../core/lib/plugin/host";
import { interactionPlugin } from "./plugin";
import { ASK_COMMAND_NAME } from "./constants";

const HOST_FOR_TEST = createPluginHost([interactionPlugin]);

describe("the interaction plugin's registration", () => {
  test("it declares the one command, on the name a guardrail rule points at", () => {
    expect(HOST_FOR_TEST.slots.commands.map((command) => command.name)).toEqual([
      ASK_COMMAND_NAME,
    ]);
  });

  test("the command is a command: it claims no door to the model", () => {
    expect(HOST_FOR_TEST.slots.agent).toEqual([]);
    expect(HOST_FOR_TEST.contributionsFor("interaction").agent).toEqual([]);
  });

  test("its calls are drawn by this plugin's rows", () => {
    const surfaces = HOST_FOR_TEST.slots.rows.filter((surface) =>
      surface.owns(ASK_COMMAND_NAME),
    );

    expect(surfaces.map((surface) => surface.key)).toEqual(["ask"]);
  });
});
