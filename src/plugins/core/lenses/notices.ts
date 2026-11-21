const countOf = (details: unknown, key: string): number | null => {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

const flagOf = (details: unknown, key: string): boolean => {
  if (typeof details !== "object" || details === null) return false;
  const value = (details as Record<string, unknown>)[key];
  return value !== undefined && value !== null && value !== false;
};

export function cutNotesOf(details: unknown): string[] {
  const notes: string[] = [];
  if (
    countOf(details, "matchLimitReached") !== null ||
    countOf(details, "resultLimitReached") !== null ||
    countOf(details, "entryLimitReached") !== null
  )
    notes.push("limit reached");
  if (flagOf(details, "truncation")) notes.push("size limit reached");
  if (flagOf(details, "linesTruncated")) notes.push("long lines cut");
  return notes;
}
