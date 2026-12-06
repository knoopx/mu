import { describe, expect, test } from "vitest";
import { existsSync, readFileSync } from "node:fs";

import { displayPath, muPathUnder, muStateDir } from "../utils/paths";
import { ALWAYS_ARMED, pluginArmFile, pluginArming } from "./store";

/** The switch file, which the test run holds in its scratch state folder. */
const armFile = (): string => muPathUnder(muStateDir(), "plugins.json");

const savedNames = (): string[] => {
  if (!existsSync(armFile())) return [];
  const body = JSON.parse(readFileSync(armFile(), "utf8")) as {
    disabled?: unknown;
  };
  return Array.isArray(body.disabled)
    ? body.disabled.filter((name): name is string => typeof name === "string")
    : [];
};

const arm = (name: string): void => {
  if (!pluginArming.isOn(name)) pluginArming.toggle(name);
};

describe("the plugin switches", () => {
  test("switching a plugin off writes the switch to the state folder", () => {
    arm("markdown");

    const note = pluginArming.toggle("markdown");
    try {
      expect(note).toContain("markdown is off");
      expect(pluginArming.isOn("markdown")).toBe(false);
      expect(existsSync(armFile())).toBe(true);
      expect(savedNames()).toContain("markdown");
    } finally {
      pluginArming.toggle("markdown");
    }

    expect(pluginArming.isOn("markdown")).toBe(true);
    expect(savedNames()).not.toContain("markdown");
  });

  test("the file holds the switched-off plugins once each, in name order", () => {
    arm("markdown");
    arm("memory");

    pluginArming.toggle("markdown");
    pluginArming.toggle("memory");
    try {
      const names = savedNames();
      expect(names).toContain("markdown");
      expect(names).toContain("memory");
      expect(new Set(names).size).toBe(names.length);
      expect(names).toEqual([...names].sort());
    } finally {
      pluginArming.toggle("memory");
      pluginArming.toggle("markdown");
    }
  });

  test("the panel names the file the switch writes", () => {
    // The panel prints the name a person reads, so the tilde stands where the
    // folder of their home does; the file behind it is the one the switch writes.
    expect(pluginArmFile()).toBe(displayPath(armFile()));
  });

  test("core stays armed, and mu writes no switch for it", () => {
    expect(pluginArming.toggle(ALWAYS_ARMED)).toContain(
      "core is the window itself",
    );
    expect(pluginArming.isOn(ALWAYS_ARMED)).toBe(true);
    expect(savedNames()).not.toContain(ALWAYS_ARMED);
  });
});
