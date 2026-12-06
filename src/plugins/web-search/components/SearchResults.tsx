import { type JSX } from "react";

import {
  ToolFailedBody,
  ToolRunningBody,
} from "../../core/components/ToolStateBody";
import { toolColumn } from "../../core/lib/ui/toolRows";
import { useAdwaita } from "adwaita-gpuix";
import { DUCKDUCKGO_SEARCH_TOOL } from "../constants";
import { type WebSearchDetails, type WebSearchResult } from "../types";

import { LinkListSkeleton, LinkRow } from "./LinkRow";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";

export function isSearchCommand(name: string): boolean {
  return name.toLowerCase() === DUCKDUCKGO_SEARCH_TOOL;
}

function searchDetailsOf(
  item: ToolTranscriptItem,
): WebSearchDetails | undefined {
  const details = item.details as WebSearchDetails | undefined;
  if (details === undefined || details === null || typeof details !== "object")
    return undefined;
  return Array.isArray(details.results) ? details : undefined;
}

function queryOf(item: ToolTranscriptItem): string {
  const args = item.args as { query?: unknown } | undefined;
  if (typeof args?.query === "string") return args.query.trim();
  return searchDetailsOf(item)?.query ?? "";
}

export function searchPreviewOf(item: ToolTranscriptItem): string {
  const query = queryOf(item);
  const details = searchDetailsOf(item);
  const count = details?.count ?? details?.results.length ?? 0;

  if (item.status === "running") return query;
  if (item.status === "error")
    return query === "" ? "search failed" : `${query} · failed`;
  if (details === undefined) return query;
  if (details.status === "no-results" || count === 0)
    return `${query} · no results`;
  return `${query} · ${count} ${count === 1 ? "result" : "results"}`;
}

function metaText(row: WebSearchResult): string {
  if (row.host === "") return row.snippet;
  return row.snippet === "" ? row.host : `${row.host} — ${row.snippet}`;
}

export function searchHasBody(item: ToolTranscriptItem): boolean {
  if (item.status === "error") return true;
  if (item.status === "running") return true;
  return (searchDetailsOf(item)?.results.length ?? 0) > 0;
}

export interface SearchResultsProps {
  item: ToolTranscriptItem;
}

export function SearchResults({
  item,
}: SearchResultsProps): JSX.Element | null {
  const t = useAdwaita();
  const details = searchDetailsOf(item);
  const query = queryOf(item);

  if (item.status === "error") {
    const message = item.output.trim();
    return <ToolFailedBody text={message === "" ? "Search failed" : message} />;
  }

  if (item.status === "running" && details === undefined) {
    return (
      <ToolRunningBody>
        <LinkListSkeleton />
      </ToolRunningBody>
    );
  }

  const results = details?.results ?? [];
  if (results.length === 0) return null;

  return (
    <div style={toolColumn(t)}>
      {results.map((row, i) => (
        <LinkRow
          key={`${String(row.rank)}-${row.url}`}
          rank={row.rank}
          title={row.title === "" ? row.host : row.title}
          meta={metaText(row)}
          url={row.url}
          first={i === 0}
        />
      ))}
    </div>
  );
}
