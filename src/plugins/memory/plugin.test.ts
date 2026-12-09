import { describe, expect, test } from "vitest";

import "../registry";
import { createPluginHost } from "../core/lib/plugin/host";
import { hasChord } from "../../keybindings/manager";
import { memoryPlugin } from "./plugin";
import { MEMORY_ICON, MEMORY_PLUGIN, MEMORY_COMMAND_NAMES } from "./constants";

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

  test("the panel answers the write a human makes, and prints a word for it", () => {
    const panel = host.slots.panels[0];

    expect(panel.deletes).toBe("forget");
    expect(typeof panel.deleteRow).toBe("function");

    // The store holds no word for standing behind a record, so the panel
    // answers no choose of its own: its rows answer a click and nothing else.
    expect(panel.choose).toBeUndefined();
    expect(panel.pick).toBeUndefined();

    expect(panel.panel).toBeDefined();
  });

  test("the panel has a command of its own, and it opens this plugin's own band", () => {
    const commands = host.slots.composerCommands;
    expect(commands.length).toBe(1);
    const command = commands[0];
    expect(command.name).toBe(MEMORY_PLUGIN);
    expect(command.description).not.toBe("");
    expect(command.icon).toBe(MEMORY_ICON);
    expect(command.target).toBe("memories");
    expect(host.contributionsFor(MEMORY_PLUGIN).composerCommands).toEqual([
      MEMORY_PLUGIN,
    ]);
  });

  test("seven commands, and none of them is the door to the model", () => {
    const figures = host.contributionsFor(MEMORY_PLUGIN);
    expect(figures.commands).toEqual([...MEMORY_COMMAND_NAMES]);

    expect(figures.rows).toEqual(["memory"]);
    expect(figures.extensions).toBe(1);
    expect(figures.panels).toEqual(["memories"]);

    expect(host.slots.agent).toEqual([]);
  });

  test("every command carries a mark, so no call lands in the log without one", () => {
    for (const name of MEMORY_COMMAND_NAMES) {
      expect(host.slots.toolIcons.get(name)).toBeTruthy();
    }
  });
});

describe("the memory plugin's own manual", () => {
  const host = createPluginHost([memoryPlugin]);

  test("it writes its own manual into the memory store", () => {
    const pages = host.slots.memory;
    expect(pages).toHaveLength(1);
    const page = pages[0];

    expect(page.name).toBe("memory");
    expect(page.description.split("\n")).toHaveLength(1);
    for (const call of [
      "memory-get",
      "memory-search",
      "memory-add",
      "memory-update",
    ])
      expect(page.body).toContain(call);
    expect(host.contributionsFor(MEMORY_PLUGIN).memory).toEqual(["memory"]);
  });
});
