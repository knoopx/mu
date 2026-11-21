import { Type } from "typebox";

import {
  DEFAULT_SWEEP_FILES,
  MAX_NAME_CHARS,
  MAX_PATH_CHARS,
} from "../constants";

export const nameParam = (what: string) =>
  Type.String({
    minLength: 1,
    maxLength: MAX_NAME_CHARS,
    description:
      "The name, exactly as the source spells it. Case-sensitive: a name typed with the wrong case answers nothing." +
      what,
  });

export const toParam = () =>
  Type.String({
    minLength: 1,
    maxLength: MAX_NAME_CHARS,
    description:
      "The new spelling: one plain identifier. No path, no spaces, no punctuation, and no digit at the front.",
  });

export const fileParam = (what: string) =>
  Type.Optional(
    Type.String({
      minLength: 1,
      maxLength: MAX_PATH_CHARS,
      description:
        "The file the definition stands in, project-relative (`src/plugins/symbols/lib/index.ts`), or its tail (`index.ts`)." +
        what,
    }),
  );

export const atParam = (what: string) =>
  Type.Optional(
    Type.Number({
      minimum: 1,
      description:
        "The line the definition stands at, when the same name is defined more than once." +
        what,
    }),
  );

export const scopeParam = () =>
  Type.Optional(
    Type.String({
      minLength: 1,
      description:
        "Work only under this folder or file prefix (`src/plugins`). Empty covers the whole project.",
    }),
  );

export const previewParam = (what: string) =>
  Type.Optional(
    Type.Boolean({
      description:
        "Answer what the call would change and write nothing." + what,
    }),
  );

export const limitParam = (unit: string) =>
  Type.Optional(
    Type.Number({
      minimum: 1,
      description: `How many ${unit} the sweep reads, at most.`,
    }),
  );

// Where the call says the definition stands, when the same name is spelled in
// more than one file: the file it named, and the line it named with it.
export interface AskedSite {
  file: string;
  at: number;
}

export const askedSiteOf = (params: {
  file?: string;
  at?: number;
}): AskedSite => ({
  file: (params.file ?? "").trim(),
  at: Math.trunc(params.at ?? 0),
});

// The two bounds every sweep call is planned over: the folder it stays inside,
// and how many files it reads at most.
export interface SweepArgs {
  scope: string;
  limit: number;
}

export const sweepArgsOf = (params: {
  scope?: string;
  limit?: number;
}): SweepArgs => ({
  scope: (params.scope ?? "").trim(),
  limit: Math.trunc(params.limit ?? DEFAULT_SWEEP_FILES),
});
