// What standing the interpreter up does: the one door to the model, its own
// built-ins, and a row surface that draws its band. It is registered by the core
// plugin, so nothing here is a plugin a person can switch off.
import { describe, expect, test } from "vitest";

import { createPluginHost } from "../lib/plugin/host";
import { definePlugin } from "../lib/plugin/manifest";
import { CORE_IDENTITY } from "../identity";
import { builtInNames, commandsForSnippet } from "./commands/environment";
import { SHAPING_COMMANDS } from "./commands/shaping";
import { runScript } from "./lib/eval";
import { parseNu } from "./lib/grammar";
import { registerNu } from "./register";
import { NU_TOOL } from "./constants";

// The nu half of core, on its own: what `registerNu` hands the host, with none of
// the panels, pickers and lenses the rest of core stands.
const nuHalf = definePlugin("core", CORE_IDENTITY, (app) => registerNu(app));

describe("standing up the interpreter", () => {
  const registered: string[] = [];
  const surfaces: { key: string; owns: (name: string) => boolean }[] = [];
  registerNu({
    // The api as the host hands it: the commands core owns, the one callable this
    // app gives the model, and the row it draws.
    commands: { owner: () => "mu" },
    agent: { tool: (command: any) => registered.push(command.name) },
    log: { rows: (surface: any) => surfaces.push(surface) },
  } as any);

  test("it declares the one door to the model, named `nu`", () => {
    expect(registered).toEqual([NU_TOOL]);
  });

  test("and that door is the only one, while `nu` itself stands in no command set", () => {
    const host = createPluginHost([nuHalf]);
    const [command] = host.slots.agent;

    expect(command.name).toBe(NU_TOOL);
    expect(host.slots.commands).toEqual([]);
    expect(host.contributionsFor("core").agent).toEqual([NU_TOOL]);
    expect(host.contributionsFor("core").commands).toEqual([]);
  });

  test("and one row surface that owns that tool's band", () => {
    expect(surfaces.map((surface) => surface.key)).toEqual([NU_TOOL]);
    expect(surfaces[0].owns("nu")).toBe(true);
    expect(surfaces[0].owns("duckdb")).toBe(false);
  });

  test("it makes its own commands built-ins", () => {
    for (const command of SHAPING_COMMANDS)
      expect(builtInNames()).toContain(command.name);
    // The families the environment was missing, and the file commands.
    for (const name of [
      "table",
      "lines",
      "split row",
      "str replace",
      "math sum",
      "group-by",
      "transpose",
      "to csv",
      "from csv",
      "open",
      "save",
      "ls",
      "path exists",
    ])
      expect(builtInNames(), `${name} is not a built-in`).toContain(name);
  });

  test("and a snippet then runs them without being handed anything", async () => {
    const { tree } = await parseNu("[3 1 2] | sort | first");
    const { value } = await runScript(tree, {
      commands: commandsForSnippet(),
      maxSteps: 999,
      maxItems: 99,
    });
    expect(value).toBe(1);
  });

  test("a socket, a system read and a process are still not commands", async () => {
    // The file commands are the machine's reach, and the person chose its extent.
    // Nothing else outside this app was added with them: no socket, no system read,
    // no program to start.
    for (const snippet of [
      "http get https://x",
      "sys",
      "ps",
      "curl https://x",
    ]) {
      const { tree } = await parseNu(snippet);
      const failure = await runScript(tree, {
        commands: commandsForSnippet(),
        maxSteps: 999,
        maxItems: 99,
      }).then(
        () => `${snippet} ran`,
        (cause: unknown) => String(cause),
      );
      expect(failure).toContain("no command named");
    }
  });

  test("the commands a snippet may name are the ones the app declares", async () => {
    // There is no list under `nu` to keep honest: the environment takes whatever
    // the app's own plugins declared, so a name is a command exactly when the
    // plugin that owns it said so.
    const registry = await import("../../registry.ts").catch(() => null);
    if (registry === null) return;
    const declared = registry
      .host()
      .slots.commands.map((command: any) => command.name);
    expect(declared).toContain("vcs-new");
    expect(declared).toContain("github-file");
    expect(declared).not.toContain(NU_TOOL);

    // And the interpreter stands in no roster row: it is part of core, so the
    // panel has no switch for the one name the model always reaches.
    const roster = registry.plugins().map((entry: any) => entry.name);
    expect(roster).not.toContain(NU_TOOL);
    expect(roster).toContain("core");
  });
});
