import { describe, expect, test } from "vitest";

import { createPluginHost } from "../core/lib/plugin/host";
import { SCRIPT_ICON, TYPESCRIPT_ICON } from "./constants";
import { readScripts } from "./lib/scripts";
import { typescriptPlugin } from "./plugin";

describe("the typescript plugin's registration", () => {
  // The volume carries the project's own manifest and runtime marker (test/disk
  // seeds them), so readScripts sees the scripts this build writes.
  const project = process.cwd();

  const host = createPluginHost([typescriptPlugin]);
  const scripts = readScripts(project);
  const commands = host.slots.composerCommands;

  test("one command per script the project writes, and no more", () => {
    expect(commands.map((command) => command.name)).toEqual(
      scripts.map((script) => `nodejs:${script.name}`),
    );
    expect(host.contributionsFor("typescript").composerCommands).toEqual(
      commands.map((command) => command.name),
    );
  });

  test("the project's own scripts are the rows the palette gets", () => {
    const names = commands.map((command) => command.name);
    expect(names).toContain("nodejs:dev");
    expect(names).toContain("nodejs:typecheck");
    expect(names).toContain("nodejs:format");
  });

  test("every command is a sentence for the agent and opens no surface", () => {
    for (const command of commands) {
      expect((command.run ?? "").trim()).not.toBe("");
      expect(command.run).toContain("bun run ");
      expect(command.target).toBeUndefined();
    }
  });

  test("the formatter and the linter reach every session through the app's checks", () => {
    expect(host.slots.extensions).toHaveLength(0);
    expect(host.contributionsFor("typescript").extensions).toBe(0);
    expect(host.slots.formatters.map((entry) => entry.formatter.id)).toEqual([
      "prettier",
    ]);
    expect(host.slots.linters.map((entry) => entry.linter.id)).toEqual(["tsc"]);
  });

  test("it registers a formatter, a linter, runners and commands, and nothing that opens", () => {
    const figures = host.contributionsFor("typescript");
    expect(figures.commands).toEqual([]);
    expect(figures.panels).toEqual([]);
    expect(figures.rows).toEqual([]);
    expect(figures.lenses).toEqual([]);

    expect(figures.formatters).toEqual(["prettier"]);
    expect(figures.linters).toEqual(["tsc"]);
    expect(figures.testing).toEqual(["vitest", "bun", "jest"]);
    expect(host.slots.testing.map((entry) => entry.provider.id)).toEqual([
      "vitest",
      "bun",
      "jest",
    ]);
  });

  test("the plugin and its rows each carry a mark", () => {
    expect(typescriptPlugin.identity.icon).toBe(TYPESCRIPT_ICON);
    for (const command of commands) expect(command.icon).toBe(SCRIPT_ICON);
  });
});
