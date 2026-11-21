import { freshnessLabel } from "../../../core/lib/utils/measures";
import type { Headline } from "./types";

export const windowPhrase = (window: string): string =>
  window.endsWith("w")
    ? `the last ${window.slice(0, -1)} week${window.slice(0, -1) === "1" ? "" : "s"}`
    : `the last ${window.slice(0, -1)} day${window.slice(0, -1) === "1" ? "" : "s"}`;

export function metaOf(headline: Headline, now: number = Date.now()): string {
  const who = headline.source === "" ? headline.host : headline.source;
  const age = freshnessLabel(headline.published, now);

  return [who, age].filter((part) => part !== "").join(" · ");
}

export function headlinesText(
  query: string,
  window: string,
  rows: readonly Headline[],
): string {
  if (rows.length === 0)
    return `No headlines for "${query}" in ${windowPhrase(window)}.`;

  const lines: string[] = [
    `${String(rows.length)} ${rows.length === 1 ? "headline" : "headlines"} for "${query}" in ${windowPhrase(window)}:`,
    "",
  ];

  for (const row of rows) {
    const meta = metaOf(row);
    lines.push(
      `${String(row.rank)}. ${row.title}${meta === "" ? "" : ` — ${meta}`}`,
    );
    lines.push(`   ${row.url}`);
  }

  lines.push("");
  lines.push(
    "The list is the feed's own ranking, not newest first; the age beside each item is its publication date.",
  );

  return lines.join("\n");
}
