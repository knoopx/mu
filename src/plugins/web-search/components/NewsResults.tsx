import { useAdwaita } from "adwaita-gpuix";
import { type JSX } from "react";

import {
  ToolFailedBody,
  ToolRunningBody,
} from "../../core/components/ToolStateBody";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import { toolColumn } from "../../core/lib/ui/toolRows";
import { GOOGLE_NEWS_SEARCH_TOOL } from "../constants";
import { metaOf } from "../lib/googleNews/text";
import type { Headline, NewsSearchDetails } from "../types";
import { LinkListSkeleton, LinkRow } from "./LinkRow";

export function isNewsCommand(name: string): boolean {
  return name.toLowerCase() === GOOGLE_NEWS_SEARCH_TOOL;
}

function newsDetailsOf(
  item: ToolTranscriptItem,
): NewsSearchDetails | undefined {
  const details = item.details as NewsSearchDetails | undefined;
  if (details === undefined || details === null || typeof details !== "object")
    return undefined;
  return Array.isArray(details.headlines) ? details : undefined;
}

function queryOf(item: ToolTranscriptItem): string {
  const args = item.args as { query?: unknown } | undefined;
  if (typeof args?.query === "string") return args.query.trim();
  return newsDetailsOf(item)?.query ?? "";
}

function windowOf(item: ToolTranscriptItem): string {
  const args = item.args as { when?: unknown } | undefined;
  if (typeof args?.when === "string") return args.when.trim();
  return newsDetailsOf(item)?.window ?? "";
}

export function newsPreviewOf(item: ToolTranscriptItem): string {
  const query = queryOf(item);
  const details = newsDetailsOf(item);
  const count = details?.headlines.length ?? 0;
  const window = windowOf(item);

  if (item.status === "running") return query;
  if (item.status === "error")
    return query === "" ? "news search failed" : `${query} · failed`;
  if (details === undefined) return query;
  if (details.status === "no-results" || count === 0)
    return `${query} · nothing written in the last ${window}`;

  return `${query} · ${count} ${count === 1 ? "headline" : "headlines"}`;
}

export function newsHasBody(item: ToolTranscriptItem): boolean {
  if (item.status === "error") return true;
  if (item.status === "running") return true;
  return (newsDetailsOf(item)?.headlines.length ?? 0) > 0;
}

export interface NewsResultsProps {
  item: ToolTranscriptItem;
}

export function NewsResults({ item }: NewsResultsProps): JSX.Element | null {
  const t = useAdwaita();
  const details = newsDetailsOf(item);
  const query = queryOf(item);

  if (item.status === "error") {
    const message = item.output.trim();
    return (
      <ToolFailedBody text={message === "" ? "News search failed" : message} />
    );
  }

  if (item.status === "running" && details === undefined) {
    return (
      <ToolRunningBody>
        <LinkListSkeleton />
      </ToolRunningBody>
    );
  }

  const headlines: Headline[] = details?.headlines ?? [];
  if (headlines.length === 0) return null;

  return (
    <div style={toolColumn(t)}>
      {headlines.map((row, i) => (
        <LinkRow
          key={`${String(row.rank)}-${row.url}`}
          rank={row.rank}
          title={row.title}
          meta={metaOf(row)}
          url={row.url}
          first={i === 0}
        />
      ))}
    </div>
  );
}
