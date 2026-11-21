import type { SessionEntry } from "@earendil-works/pi-coding-agent";

import { ARCHIVE_KEY } from "../constants";
import type { SnapcompactArchive, SnapcompactDetails } from "../types";

export function isSnapcompactDetails(
  details: unknown,
): details is SnapcompactDetails {
  if (typeof details !== "object" || details === null) return false;
  const archive = (details as Record<string, unknown>)[ARCHIVE_KEY];
  return (
    typeof archive === "object" &&
    archive !== null &&
    Array.isArray((archive as { frames?: unknown }).frames)
  );
}

export const archiveOf = (details: SnapcompactDetails): SnapcompactArchive =>
  details[ARCHIVE_KEY];

export function latestSnapcompactDetails(
  entries: readonly SessionEntry[],
): SnapcompactDetails | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry?.type !== "compaction") continue;
    if (isSnapcompactDetails(entry.details)) return entry.details;
  }
  return undefined;
}
