import { describe, expect, test } from "bun:test";

import "../registry";
import { createPluginHost } from "../core/lib/plugin/host";
import { hasChord } from "../../keybindings/manager";
import { memoryPlugin } from "./plugin";
import { MEMORY_ICON, MEMORY_PLUGIN, MEMORY_TOOL_NAMES } from "./constants";

describe("the memory plugin's registration", () => {
  const host = createPluginHost([memoryPlugin]);

  test("it gives the app one panel, on a chord the window actually knows", () => {
    const panels = host.slots.panels;
    expect(panels.length).toBe(1);
    const panel = panels[0];
    expect(panel.target).toBe("memories");
    expect(panel.keybinding).toBe("composer.memories");
    expect(hasChord(panel.keybinding ?? "")).toBe(true);
  });

  test("the panel answers both writes a human makes, and prints a word for each", () => {
    const panel = host.slots.panels[0];

    expect(panel.choose).toBe("vouch");
    expect(typeof panel.pick).toBe("function");
    expect(panel.deletes).toBe("forget");
    expect(typeof panel.deleteRow).toBe("function");

    expect(panel.panel).toBeDefined();
  });

  test("the panel has a command of its own, and it opens this plugin's own band", () => {
    const commands = host.slots.commands;
    expect(commands.length).toBe(1);
    const command = commands[0];
    expect(command.name).toBe(MEMORY_PLUGIN);
    expect(command.description).not.toBe("");
    expect(command.icon).toBe(MEMORY_ICON);
    expect(command.target).toBe("memories");
    expect(host.contributionsFor(MEMORY_PLUGIN).commands).toEqual([
      MEMORY_PLUGIN,
    ]);
  });

  test("seven calls, and every one of them is in the memory toolset", () => {
    const figures = host.contributionsFor(MEMORY_PLUGIN);
    expect(figures.tools).toEqual([...MEMORY_TOOL_NAMES]);

    expect(figures.rows).toEqual(["memory"]);
    expect(figures.extensions).toBe(1);
    expect(figures.panels).toEqual(["memories"]);

    const declared = host.slots.toolsets.get("memory");
    expect(declared).toBeDefined();
    expect(declared?.summary).not.toBe("");
    expect(declared?.tools.map((one) => one.name)).toEqual([
      ...MEMORY_TOOL_NAMES,
    ]);
  });

  test("every tool carries a mark, so no call lands in the log without one", () => {
    for (const name of MEMORY_TOOL_NAMES) {
      expect(host.slots.toolIcons.get(name)).toBeTruthy();
    }
  });
});

describe("the memory plugin's skill", () => {
  const host = createPluginHost([memoryPlugin]);

  test("it writes its own manual on the session's skill shelf", () => {
    const skills = host.slots.skills;
    expect(skills).toHaveLength(1);
    const page = skills[0];

    expect(page.name).toBe("memory");
    expect(page.description.split("\n")).toHaveLength(1);
    for (const call of [
      "memory-get",
      "memory-search",
      "memory-add",
      "memory-update",
    ])
      expect(page.body).toContain(call);
    expect(host.contributionsFor(MEMORY_PLUGIN).skills).toEqual(["memory"]);
  });
});
