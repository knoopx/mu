import {
  AgentBridge,
  type SessionDeleteResult,
  type SessionInfo,
} from "../agent/agentService";
import { transcriptItemsFromMessages } from "../agent/transcriptState";
import type { TranscriptItem } from "../agent/transcriptState";
import { formatSpan, relativeAge } from "../utils/time";
import { firstLine } from "../../../../utils/truncate";

export const SESSION_ROWS_CAP = 100;

export interface SessionListRow {
  path: string;
  label: string;
  age: string;

  messages: number;

  duration: string;
}

export interface SessionPreviewData {
  label: string;
  age: string;
  items: TranscriptItem[];
  empty: boolean;
  startTs?: number;
}

export interface SessionList {
  rows(cwd: string): Promise<SessionListRow[]>;
  preview(row: SessionListRow, cwd: string): SessionPreviewData;
  remove(path: string): SessionDeleteResult;
}

function sessionRows(sessions: readonly SessionInfo[]): SessionListRow[] {
  return sessions.map((s) => {
    const spanMs = s.modified.getTime() - s.created.getTime();
    return {
      path: s.path,
      label: firstLine((s.name ?? s.firstMessage).trim()) || "(no message)",
      age: relativeAge(s.modified),
      messages: s.messageCount,
      duration: formatSpan(spanMs / 1000),
    };
  });
}

export const byRecentSession = (a: SessionInfo, b: SessionInfo): number =>
  b.modified.getTime() - a.modified.getTime();

const previewOf = (
  row: SessionListRow,
  items: TranscriptItem[],
  startTs?: number,
): SessionPreviewData => ({
  label: row.label,
  age: row.age,
  items,
  empty: items.length === 0,
  ...(startTs === undefined ? {} : { startTs }),
});

// The log the window shows: the conversation's own rows, or the rows of the
// session a history panel stands for. Boards are read out of that log, so the
// preview and the pane must read the same one.
export const logShownOf = (
  preview: SessionPreviewData | null,
  items: TranscriptItem[],
): TranscriptItem[] => (preview === null ? items : preview.items);

export const liveSessionList: SessionList = {
  rows: (cwd) =>
    AgentBridge.listSessions(cwd).then((all) =>
      sessionRows([...all].sort(byRecentSession).slice(0, SESSION_ROWS_CAP)),
    ),
  preview: (row, cwd) => {
    try {
      const items = transcriptItemsFromMessages(
        AgentBridge.readSessionMessages(row.path, cwd),
      );
      return previewOf(row, items, AgentBridge.readSessionStartTs(row.path));
    } catch {
      return previewOf(row, []);
    }
  },
  remove: (path) => AgentBridge.deleteSession(path),
};
