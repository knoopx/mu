import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { muConfigDir, muPathUnder } from "./paths";

const SETTINGS_FILE_NAME = "settings.json";

const INDENT = 2;

/** The one settings file mu reads and writes: the user's own. */
export const muSettingsPath = (env: NodeJS.ProcessEnv = process.env): string =>
  muPathUnder(muConfigDir(env), SETTINGS_FILE_NAME);

function objectOf(path: string): Record<string, unknown> | null {
  try {
    const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      return null;
    }
    return raw as Record<string, unknown>;
  } catch {
    return null;
  }
}

function fieldOf(key: string, env: NodeJS.ProcessEnv): unknown {
  return objectOf(muSettingsPath(env))?.[key];
}

/** One key into mu's own settings.json, keeping the other keys the file holds. */
export function writeMuSetting(
  key: string,
  value: unknown,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const path = muSettingsPath(env);

  let body: Record<string, unknown> = {};
  if (existsSync(path)) {
    const current = objectOf(path);
    if (current === null)
      throw new Error(`${path} holds no json object to add the key to`);
    body = current;
  }

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    `${JSON.stringify({ ...body, [key]: value }, null, INDENT)}\n`,
    "utf8",
  );
  return path;
}

/** One key out of mu's own settings.json, or nothing when no file answers it. */
export function muSetting(
  key: string,
  env: NodeJS.ProcessEnv = process.env,
): unknown {
  return fieldOf(key, env);
}
