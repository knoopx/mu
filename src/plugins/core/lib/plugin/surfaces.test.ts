import { describe, expect, test } from "vitest";

import type { JSX } from "react";
import { createPluginHost, type PluginHost } from "./host";
import {
  definePlugin,
  NO_PREVIEW,
  type Command,
  type ToolRowSurface,
} from "./manifest";
import {
  agentTools,
  agentToolNames,
  answerBodiesOf,
  headerChipsOf,
  ownsItsRows,
  toolPreviewOf,
  declaredToolNames,
} from "./surfaces";
import type { ToolTranscriptItem } from "../agent/transcriptState";

const bodyOf = (word: string): JSX.Element => word as unknown as JSX.Element;

const NAMED_BODY = bodyOf("named");
const SHAPE_BODY = bodyOf("shape");

const rowPlugin = (name: string, surface: ToolRowSurface) =>
  definePlugin(
    name,
    {
      title: "Rows",
      summary: "one row surface, for the claim test",
      icon: "visibility",
      category: "surface",
    },
    (app) => {
      app.log.rows(surface);
    },
  );

const call = (name: string): ToolTranscriptItem => ({
  kind: "tool",
  id: `call-${name}`,
  toolCallId: `call-${name}`,
  name,
  args: { path: "src/a.ts" },
  status: "ok",
  output: "the answer",
  details: undefined,
});

const shapeSurface = rowPlugin("lenses", {
  key: "lens",
  claim: "shape",
  owns: () => true,
  body: () => SHAPE_BODY,
  preview: () => "shape read it",
});

const namedSurface = rowPlugin("vcs", {
  key: "vcs",
  owns: (tool) => tool === "vcs-log",
  body: () => NAMED_BODY,
  preview: () => "vcs states its own figures",
});

const build = (
  ...plugins: Parameters<typeof createPluginHost>[0]
): PluginHost => createPluginHost(plugins);

describe("who draws a call", () => {
  test("a surface that names the tool answers, and the shape claim never sees the call", () => {
    const host = build(shapeSurface, namedSurface);

    const panels = answerBodiesOf(host, call("vcs-log"));
    expect(panels.map((panel) => panel.key)).toEqual(["vcs"]);
    expect(panels[0]?.body).toBe(NAMED_BODY);
    expect(toolPreviewOf(host, call("vcs-log"))).toBe(
      "vcs states its own figures",
    );
    expect(headerChipsOf(host, call("vcs-log"))).toEqual([]);
  });

  test("a call no surface names is the shape claim's, so its answer is still read", () => {
    const host = build(shapeSurface, namedSurface);

    expect(answerBodiesOf(host, call("apply_patch")).map((p) => p.key)).toEqual(
      ["lens"],
    );
    expect(toolPreviewOf(host, call("apply_patch"))).toBe("shape read it");
    expect(ownsItsRows(host, call("apply_patch"))).toBe(true);
  });

  test("a shape claim alone still draws the calls it covers", () => {
    const host = build(shapeSurface);

    expect(answerBodiesOf(host, call("vcs-log")).map((p) => p.key)).toEqual([
      "lens",
    ]);
  });

  test("a named surface that states no figures does not hand its header to the shape claim", () => {
    const quiet = rowPlugin("quiet", {
      key: "quiet",
      owns: (tool) => tool === "vcs-log",
      body: () => NAMED_BODY,
      preview: () => null,
    });
    const host = build(shapeSurface, quiet);

    expect(toolPreviewOf(host, call("vcs-log"))).toBeNull();
  });

  test("a surface that asks for a bare header ends the search", () => {
    const bare = rowPlugin("bare", {
      key: "bare",
      owns: (tool) => tool === "vcs-log",
      body: () => NAMED_BODY,
      preview: () => NO_PREVIEW,
    });
    const host = build(shapeSurface, bare);

    expect(toolPreviewOf(host, call("vcs-log"))).toBe(NO_PREVIEW);

    expect(toolPreviewOf(host, call("apply_patch"))).toBe("shape read it");
  });
});

// The loadout: one door named to the model, and the commands that stand
// behind it — registered so a snippet can call them, and named to nobody.
const commandOf = (name: string): Command =>
  ({
    name,
    icon: "terminal",
    label: name,
    description: "one command, for the loadout test",
    parameters: {} as never,
    async execute(): Promise<never> {
      return undefined as never;
    },
  }) as unknown as Command;

const door = definePlugin(
  "core",
  {
    title: "Interpreter",
    summary: "the one door this app hands the model",
    icon: "terminal",
    category: "agent",
  },
  (app) => {
    app.agent.tool(commandOf("nu"));
  },
);

const commands = definePlugin(
  "vcs",
  {
    title: "Commands",
    summary: "commands reached through that door",
    icon: "terminal",
    category: "agent",
  },
  (app) => {
    app.commands.register(commandOf("vcs-log"), commandOf("vcs-new"));
  },
);

describe("what pi is handed", () => {
  test("the model is handed one name, and the commands stay behind it", () => {
    const handed = agentTools(build(door, commands));

    expect(handed.map((tool) => `${tool.name}:${tool.exposure}`)).toEqual([
      "nu:direct",
      "vcs-log:deferred",
      "vcs-new:deferred",
    ]);
  });

  test("the names this app declares are the door alone", () => {
    expect(declaredToolNames(build(door, commands))).toEqual(["nu"]);
  });

  test("every name the app can run is still named, declared or not", () => {
    expect(agentToolNames(build(door, commands))).toEqual([
      "nu",
      "vcs-log",
      "vcs-new",
    ]);
  });
});
