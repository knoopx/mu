import { describe, expect, test } from "bun:test";

import { host } from "../../../registry";
import { hasChord } from "../../../../keybindings/manager";
import { commandSurfaces, panelSurfaces } from "../plugin/surfaces";
import type { CommandSurface } from "../plugin/manifest";
import {
  descendIntoPanel,
  runChatCommand,
  type ChatCommandContext,
} from "./panelActions";
import { draftMode, pickMode, type ComposerMode } from "./mode";

interface Calls {
  modes: ComposerMode[];
  said: string[];
  toasted: string[];
  spawned: string[];
  sent: string[];
  compact: number;
  newSession: number;
}

const calls = (): Calls => ({
  modes: [],
  said: [],
  toasted: [],
  spawned: [],
  sent: [],
  compact: 0,
  newSession: 0,
});

const contextOf = (a: Calls): ChatCommandContext => ({
  setMode: (mode) => a.modes.push(mode),
  sendInstruction: (text) => a.sent.push(text),
  compact: () => {
    a.compact += 1;
  },
  newSession: () => {
    a.newSession += 1;
  },
  system: (text) => a.said.push(text),
  toast: (message) => {
    a.toasted.push(message);
    return message;
  },
  runBash: (command) => a.spawned.push(command),
});

const runCommandSurface = (): CommandSurface | undefined =>
  commandSurfaces(host()).find((command) => command.run !== undefined);

const panelCommand = (): CommandSurface | undefined =>
  commandSurfaces(host()).find((command) => command.target !== undefined);

describe("a command typed into the composer", () => {
  test("a command that names a panel takes the band", () => {
    const command = panelCommand();
    const target = command?.target;
    if (command === undefined || target === undefined)
      throw new Error("no command names a panel");
    const a = calls();

    runChatCommand(command.name, contextOf(a));

    const opened = a.modes.map((mode) =>
      mode.kind === "pick" ? mode.target : mode.kind,
    );
    expect(opened).toEqual([target]);
  });

  test("a command that names a command line spawns it and opens nothing", () => {
    const command = runCommandSurface();
    if (command === undefined)
      throw new Error("no command names a command line to spawn");
    const line = command.run ?? "";
    if (line === "")
      throw new Error(
        `the ${command.name} command names an empty command line`,
      );
    const a = calls();

    runChatCommand(command.name, contextOf(a));

    expect(a.spawned).toEqual([line]);
    expect(a.sent).toEqual([]);
    expect(a.modes).toEqual([]);
    expect(a.compact).toBe(0);
    expect(a.newSession).toBe(0);
  });

  test("a command that acts on its own says what it did, and opens nothing", () => {
    const command = commandSurfaces(host()).find((one) => one.act !== undefined);
    if (command === undefined)
      throw new Error("no command carries its own action");

    const a = calls();

    runChatCommand(command.name, contextOf(a));

    expect(a.toasted).toHaveLength(1);
    expect(a.toasted[0]).not.toBe("");
    expect(a.modes).toEqual([]);
    expect(a.compact).toBe(0);
  });

  test("a command that names nothing it can open is an action on the session, or a refusal", () => {
    const a = calls();
    runChatCommand("no-such-command", contextOf(a));
    expect(a.said).toEqual(["Unknown command"]);
    expect(a.compact).toBe(0);
    expect(a.newSession).toBe(0);
  });
});

describe("going down a level", () => {
  const registeredPanes = panelSurfaces(host()).filter(
    (surface) => surface.from !== undefined,
  );

  const owners = new Set(registeredPanes.map((pane) => pane.from));

  test("the build registers panes that name the panel they answer to", () => {
    expect(registeredPanes.length).toBeGreaterThan(0);
  });

  test("the panel a pane names opens it, and keeps the list as the way back", () => {
    for (const pane of registeredPanes) {
      const a = calls();

      const standing: ComposerMode = {
        kind: "pick",
        target: pane.from!,
        index: 4,
        query: "noisy",
        under: [],
      };

      descendIntoPanel(pane.target, {
        mode: standing,
        setMode: (m) => a.modes.push(m),
      });

      expect(a.modes).toEqual([
        {
          kind: "pick",
          target: pane.target,
          index: 0,
          query: "",
          under: [{ target: pane.from!, index: 4, query: "noisy" }],
        },
      ]);
    }
  });

  test("a panel reaching for a pane that is not its own moves nothing", () => {
    for (const pane of registeredPanes) {
      for (const other of panelSurfaces(host())) {
        if (other.target === pane.from || owners.has(other.target)) continue;
        const a = calls();
        descendIntoPanel(pane.target, {
          mode: pickMode(other.target, "word"),
          setMode: (m) => a.modes.push(m),
        });
        expect(a.modes).toEqual([]);
      }
    }
  });

  test("the draft has no list to descend out of", () => {
    const a = calls();
    const pane = registeredPanes[0];
    if (pane === undefined) throw new Error("no pane is registered");
    descendIntoPanel(pane.target, {
      mode: draftMode(),
      setMode: (m) => a.modes.push(m),
    });
    expect(a.modes).toEqual([]);
  });
});
