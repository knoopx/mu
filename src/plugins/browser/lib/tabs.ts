import type { TabRecord } from "../types";

const numberOf = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const flagOf = (value: unknown): boolean =>
  value === true || value === 1 || value === "true";

function recordOf(row: Record<string, unknown>): TabRecord | null {
  const id = String(row.id ?? "").trim();
  if (id === "") return null;
  return {
    id,
    window: numberOf(row.windowId ?? row.window),
    title: String(row.title ?? "")
      .replace(/\s+/g, " ")
      .trim(),
    url: String(row.url ?? "").trim(),
    playing: flagOf(row.playing ?? row.audible),
    muted: flagOf(row.muted),
    active: flagOf(row.active),
  };
}

/** Reads the JSON array `bruvtab tabs -j` prints: one object per open tab. */
export function tabsOf(stdout: string): TabRecord[] {
  const trimmed = stdout.trim();
  if (trimmed === "") return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const tabs: TabRecord[] = [];
  for (const row of parsed) {
    if (row === null || typeof row !== "object") continue;
    const tab = recordOf(row as Record<string, unknown>);
    if (tab !== null) tabs.push(tab);
  }
  return tabs;
}

export const idsOf = (tabs: readonly TabRecord[]): string[] =>
  tabs.map((tab) => tab.id);

/** The client prefix of a tab id such as `a.1.3` — the browser it belongs to. */
export const clientOf = (tabId: string): string => tabId.split(".")[0] ?? "";

export function browserLabelOf(tabs: readonly TabRecord[]): string {
  const prefix = tabs.length === 0 ? "" : clientOf(tabs[0].id);
  return prefix === "" ? "the browser" : `browser ${prefix}`;
}

export const windowLabelOf = (tabId: string): string => {
  const parts = tabId.split(".");
  return parts.length >= 2 ? `${parts[0]}.${parts[1]}` : tabId;
};

export const looksLikeTabId = (target: string): boolean =>
  /^\d+\.\d+$|^[a-z]\w*\.\d+\.\d+$/i.test(target.trim());
