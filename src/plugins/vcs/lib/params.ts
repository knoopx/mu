import { Type } from "typebox";

const TOOL_LIMIT_CAP = 500;

export const limitParam = (unit: string, defaults = 25) =>
  Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: TOOL_LIMIT_CAP,
      description: `Cap on ${unit} (default ${String(defaults)}).`,
    }),
  );

export const offsetParam = (unit: string) =>
  Type.Optional(
    Type.Number({
      minimum: 0,
      description: `Skip the first N ${unit} (default 0).`,
    }),
  );

export const oldestFirstParam = () =>
  Type.Optional(
    Type.Boolean({
      description: "List oldest first — the default is newest first.",
    }),
  );

export const requiredText = (description: string) =>
  Type.String({ minLength: 1, pattern: "^\\s*\\S", description });

import type { NuCall } from "../../core/nu/commands/api";

/**
 * The words of a call, read the way a run reads them: a flag stands for every
 * word the command was given, so a run reads one name and never learns which
 * spelling arrived.
 */
export const wordOf = (call: NuCall, name: string): string | undefined => {
  const value = call.flag(name);
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return undefined;
};

export const switchOf = (call: NuCall, name: string): boolean =>
  call.flag(name) === true;

export const numberOf = (call: NuCall, name: string): number | undefined => {
  const value = call.flag(name);
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return undefined;
};
