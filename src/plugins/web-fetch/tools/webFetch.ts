import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { toolResult } from "../../core/lib/agent/toolText";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import { fetchWebPage } from "../lib/read";
import { pageAnswer } from "../lib/text";
import { FETCH_TOOL_LABEL, FETCH_TOOL_NAME } from "../constants";
import type { WebFetchDetails, WebFetchParams } from "../types";
import { WEB_TOOLSET } from "../../web-search/constants";

const Parameters = Type.Object({
  url: Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "The page to read — any http(s) URL. A bare host with no scheme is taken as https.",
  }),
});

async function executeWebFetch(
  params: WebFetchParams,
  signal?: AbortSignal,
): Promise<AgentToolResult<WebFetchDetails>> {
  const details = await fetchWebPage({ url: params.url, signal });
  return toolResult(pageAnswer(details), details);
}

export const webFetchTool: PluginTool<typeof Parameters, WebFetchDetails> = {
  name: FETCH_TOOL_NAME,
  toolsets: [WEB_TOOLSET],
  icon: "public",
  label: FETCH_TOOL_LABEL,
  description:
    "Reads one page and answers with its text: a site that draws its own body is read as a " +
    "browser sees it, and images come back as their alt text. A line above the page names " +
    "the URL, how long the text is, whether the answer was cut short, and whether it is a " +
    "reading kept from earlier the same day. A cut page is also kept whole in a temp file, " +
    "and the answer gives that path. Read-only.",
  promptSnippet: "Fetch one URL and answer with the page as clean text",
  promptGuidelines: [
    "Use web-fetch for the page itself: a URL a search returned, a link the user named, or documentation you were pointed at.",
    "A source with a dedicated reader goes through that reader — a repository, ref, path or PR number is a github-* read, not a fetch.",
    "The page is capped and the answer says so; do not fetch the same URL again in a session (it is cached for a day) and do not crawl a site's index looking for a fact.",
    "A capped page names a file holding the whole page — `read` that file for the rest, since a second fetch answers the same.",
    "A page that answers with no text renders itself with JavaScript — that is an answer, not a timeout. Go back to the snippet or another source.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params, signal) {
    return executeWebFetch(params, signal);
  },
};
