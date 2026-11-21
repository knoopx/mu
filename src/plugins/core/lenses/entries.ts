import { counted, countedAs } from "../lib/agent/toolText";
import { MAX_LENS_ROWS } from "../lib/lenses/budgets";

export interface ListedEntry {
  directory: boolean;
}

export interface ListingCounts {
  total: number;

  dirs: number;

  hidden: number;
}

export const listingCountsOf = (
  entries: readonly ListedEntry[],
): ListingCounts => ({
  total: entries.length,
  dirs: entries.filter((entry) => entry.directory).length,
  hidden: Math.max(0, entries.length - MAX_LENS_ROWS),
});

export const keptEntriesOf = <T>(entries: readonly T[]): readonly T[] =>
  entries.slice(0, MAX_LENS_ROWS);

export const entryCountsOf = (counts: ListingCounts): string[] => [
  countedAs(counts.total, "entry", "entries"),
  counts.dirs === 0 ? "" : counted(counts.dirs, "dir"),
];
