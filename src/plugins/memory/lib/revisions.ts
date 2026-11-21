import type { IconName } from "adwaita-gpuix";
import {
  revisionBandOf,
  type RevisionBandRow,
} from "../../core/lib/composer/revisions";
import { REVISION_REASON_CHARS } from "../constants";
import type { MemoryRevision } from "../types";

export interface RevisionRow extends RevisionBandRow {
  readable: boolean;
}

const ACTION_WORDS: Record<MemoryRevision["action"], string> = {
  create: "written",
  update: "changed",
  forget: "forgotten",
};

const ACTION_ICONS: Record<MemoryRevision["action"], IconName> = {
  create: "add",
  update: "edit-note",
  forget: "delete",
};

export const revisionWordOf = (action: MemoryRevision["action"]): string =>
  ACTION_WORDS[action];

export const revisionIconOf = (action: MemoryRevision["action"]): IconName =>
  ACTION_ICONS[action];

export function revisionRowsOf(
  revisions: readonly MemoryRevision[],
): RevisionRow[] {
  return revisions.map((entry) => ({
    ...revisionBandOf(
      {
        version: entry.version,
        word: revisionWordOf(entry.action),
        icon: revisionIconOf(entry.action),
        reason: entry.reason,
        at: entry.at,
      },
      { lineChars: REVISION_REASON_CHARS },
    ),
    readable: entry.snapshot !== null,
  }));
}
