import type { PageRecord } from "../types";

const TAB = "\t";

/**
 * `bruvtab text <id>` and `bruvtab html <id>` answer with
 * `<tab id><TAB><title><TAB><url><TAB><body>`, and the body keeps tabs.
 */
export function pageOf(raw: string, askedId: string): PageRecord {
  if (raw.trim() === "")
    return {
      tabId: askedId,
      title: "",
      url: "",
      chars: 0,
      body: "",
      truncated: false,
    };

  const parts = raw.split(TAB);
  const body =
    parts.length > 3 ? parts.slice(3).join(TAB).replace(/\s+$/, "") : raw;

  return {
    tabId: (parts[0] ?? "").trim() === "" ? askedId : (parts[0] ?? "").trim(),
    title: (parts[1] ?? "").replace(/\s+/g, " ").trim(),
    url: (parts[2] ?? "").trim(),
    chars: body.length,
    body,
    truncated: false,
  };
}

export function clippedPage(page: PageRecord, maxChars: number): PageRecord {
  if (page.body.length <= maxChars) return { ...page, truncated: false };
  return {
    ...page,
    body: `${page.body.slice(0, maxChars)}…`,
    truncated: true,
  };
}

/** One page as the reference scripts print it: a header rule, then the body. */
export function pageBlockOf(page: PageRecord, maxChars: number): string {
  const head = [
    page.tabId,
    page.url === "" ? "" : page.url,
    `${String(page.chars)} characters`,
    page.truncated ? `first ${String(maxChars)} shown` : "",
  ]
    .filter((part) => part !== "")
    .join(" · ");
  return `=== ${head} ===\n${page.body}`;
}

/** `bruvtab eval` prints a JSON value, or plain text when the page did. */
export function valueOf(stdout: string): string {
  const trimmed = stdout.trim();
  if (trimmed === "") return "";
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === "string") return parsed;
    return JSON.stringify(parsed);
  } catch {
    return trimmed;
  }
}

export function screenshotOf(stdout: string): {
  data: string;
  tab: string;
  window: string;
} {
  let parsed: Record<string, unknown> = {};
  try {
    const raw: unknown = JSON.parse(stdout.trim());
    if (raw !== null && typeof raw === "object")
      parsed = raw as Record<string, unknown>;
  } catch {
    parsed = {};
  }
  const data = String(parsed.data ?? "").trim();
  return {
    data: data.replace(/^data:image\/png;base64,/, ""),
    tab: String(parsed.tab ?? "").trim(),
    window: String(parsed.window ?? "").trim(),
  };
}
