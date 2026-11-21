import { expect, test } from "bun:test";

import { iconSvg } from "adwaita-gpuix";

import { HOST } from "./registry";

interface Named {
  readonly label: string;
  readonly icon: string;
}

function marksOf(rows: readonly unknown[], label: string): Named[] {
  const found: Named[] = [];
  for (const row of rows) {
    if (row === null || typeof row !== "object") continue;
    const icon = (row as { icon?: unknown }).icon;
    if (typeof icon !== "string" || icon === "") continue;
    const name = (row as { name?: unknown; id?: unknown; title?: unknown })
      .name;
    const id = (row as { id?: unknown }).id;
    const title = (row as { title?: unknown; label?: unknown }).title;
    found.push({
      label: `${label} ${String(name ?? id ?? title ?? "?")}`,
      icon,
    });
  }
  return found;
}

const marks: Named[] = [
  ...marksOf(
    HOST.plugins.map((plugin) => plugin.identity),
    "plugin",
  ),
  ...marksOf(HOST.slots.tools, "tool"),
  ...marksOf(HOST.slots.panels, "panel"),
  ...marksOf(HOST.slots.commands, "command"),
  ...marksOf(HOST.slots.banners, "banner"),
  ...[...HOST.slots.toolIcons.entries()].map(([tool, icon]) => ({
    label: `tool row ${tool}`,
    icon,
  })),
];

test("the app registers marks by the names the icon set spells", () => {
  expect(marks.length).toBeGreaterThan(40);

  const missing = marks.filter((mark) => iconSvg(mark.icon) === "");
  expect(
    missing.map((mark) => `${mark.label} → "${mark.icon}"`),
    "no icon set spells these names: the pane will wear a dot and the log row will " +
      "paint the renderer's broken-image text. Name a glyph the set has, or register " +
      "a set that has it.",
  ).toEqual([]);
});

test("the mark a plugin's own surface wears is named once, in that plugin", () => {
  const tool = HOST.slots.tools.find((one) => one.name === "duckdb");
  const queried = HOST.plugins.find((one) => one.name === "duckdb");
  expect(tool?.icon).toBe(queried?.identity.icon);
  expect(iconSvg(tool?.icon ?? "")).not.toBe("");

  const command = HOST.slots.commands.find((one) => one.name === "shell");
  const session = HOST.plugins.find((one) => one.name === "shell");
  expect(command?.icon).toBe(session?.identity.icon);
});
