import { Type } from "typebox";

import { DEFAULT_FINDING_LIMIT, MAX_FINDING_LIMIT } from "../constants";

export const limitParam = (unit: string) =>
  Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: MAX_FINDING_LIMIT,
      description: `How many ${unit} to return (default ${String(
        DEFAULT_FINDING_LIMIT,
      )}, maximum ${String(MAX_FINDING_LIMIT)}).`,
    }),
  );
