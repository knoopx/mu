import { Type } from "typebox";

import {
  DEFAULT_PAGE_CHARS,
  MAX_PAGE_CHARS,
  MAX_TABS_PER_READ,
  MIN_PAGE_CHARS,
} from "../constants";

export const tabIdsParam = () =>
  Type.Optional(
    Type.Array(Type.String({ maxLength: 40 }), {
      maxItems: MAX_TABS_PER_READ,
      description:
        "Tabs to read, as `a.1.3` (from browser-tabs). Empty reads the open tabs, up to " +
        `${String(MAX_TABS_PER_READ)} of them.`,
    }),
  );

/** The per-tab character cap, described in the units the read returns. */
export const pageCharsParam = (unit: string) =>
  Type.Optional(
    Type.Number({
      minimum: MIN_PAGE_CHARS,
      maximum: MAX_PAGE_CHARS,
      description: `Characters of ${unit} per tab (default ${String(
        DEFAULT_PAGE_CHARS,
      )}).`,
    }),
  );
