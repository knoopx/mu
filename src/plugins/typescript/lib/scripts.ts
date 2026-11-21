import { readFileSync } from "node:fs";
import { join } from "node:path";

import { MAX_SCRIPT_COMMANDS, PACKAGE_FILE } from "../constants";
import type { PackageScript } from "../types";

const SCRIPT_NAME = /^[A-Za-z0-9][A-Za-z0-9._:+-]*$/;

function textOf(root: string): string | null {
  try {
    return readFileSync(join(root, PACKAGE_FILE), "utf8");
  } catch {
    return null;
  }
}

function parsedOf(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null || Array.isArray(value))
      return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function scriptsOf(packageJson: Record<string, unknown>): PackageScript[] {
  const table = packageJson.scripts;
  if (typeof table !== "object" || table === null || Array.isArray(table))
    return [];
  const scripts: PackageScript[] = [];
  for (const [name, value] of Object.entries(table)) {
    if (!SCRIPT_NAME.test(name)) continue;
    if (typeof value !== "string") continue;
    const command = value.trim();
    if (command === "") continue;
    scripts.push({ name, command });
    if (scripts.length >= MAX_SCRIPT_COMMANDS) break;
  }
  return scripts;
}

export function readScripts(root: string): PackageScript[] {
  const text = textOf(root);
  if (text === null) return [];
  const packageJson = parsedOf(text);
  if (packageJson === null) return [];
  return scriptsOf(packageJson);
}
