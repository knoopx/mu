import { existsSync } from "node:fs";
import { join } from "node:path";

import { CONFIG_FILE_ONLY_OPTIONS, TSCONFIG_FILE } from "../constants";

export const isTypedProject = (cwd: string): boolean =>
  existsSync(join(cwd, TSCONFIG_FILE));

function configOf(shown: string): Record<string, unknown> | null {
  const start = shown.indexOf("{");
  const end = shown.lastIndexOf("}");
  if (start < 0 || end <= start) return null;

  try {
    const value: unknown = JSON.parse(shown.slice(start, end + 1));
    if (typeof value !== "object" || value === null || Array.isArray(value))
      return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** The settings the checker resolved for the project, its `extends` layers merged. */
export function optionsOf(shown: string): Record<string, unknown> {
  const options = configOf(shown)?.["compilerOptions"];
  if (typeof options !== "object" || options === null || Array.isArray(options))
    return {};
  return options as Record<string, unknown>;
}

/** Every resolved setting that a command line can carry, so one file reads the project. */
export function flagsOf(options: Record<string, unknown>): string[] {
  const flags: string[] = [];

  for (const [name, value] of Object.entries(options)) {
    if (CONFIG_FILE_ONLY_OPTIONS.includes(name)) continue;

    if (typeof value === "boolean") {
      if (value) flags.push(`--${name}`);
      continue;
    }
    if (typeof value === "string" && value !== "") {
      flags.push(`--${name}`, value);
      continue;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      flags.push(`--${name}`, String(value));
      continue;
    }
    if (Array.isArray(value)) {
      const items = value
        .filter(
          (entry) => typeof entry === "string" || typeof entry === "number",
        )
        .map((entry) => String(entry));
      if (items.length > 0) flags.push(`--${name}`, items.join(","));
    }
  }

  return flags;
}

/** The ambient declarations the project's own config names, which one file cannot see. */
export function declarationsOf(shown: string): string[] {
  const files = configOf(shown)?.["files"];
  if (!Array.isArray(files)) return [];
  return files.filter(
    (entry): entry is string =>
      typeof entry === "string" && entry.endsWith(".d.ts"),
  );
}

/** The specifier patterns `paths` answers, which no command line can carry. */
export function aliasesOf(options: Record<string, unknown>): string[] {
  const paths = options["paths"];
  if (typeof paths !== "object" || paths === null || Array.isArray(paths))
    return [];
  return Object.keys(paths as Record<string, unknown>).filter(
    (pattern) => pattern !== "*",
  );
}

export const explains = (
  specifier: string,
  patterns: readonly string[],
): boolean =>
  patterns.some((pattern) => {
    const star = pattern.indexOf("*");
    if (star < 0) return pattern === specifier;
    const head = pattern.slice(0, star);
    const tail = pattern.slice(star + 1);
    return (
      specifier.length >= head.length + tail.length &&
      specifier.startsWith(head) &&
      specifier.endsWith(tail)
    );
  });
