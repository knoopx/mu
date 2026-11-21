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
