import {
  BRUVTAB_BINARY,
  BRUVTAB_TIMEOUT_MS,
  FIREFOX_FLAG,
  JSON_FLAG,
  MUTED_FLAG,
  PLAYING_FLAG,
} from "../constants";
import type {
  BrowserStatus,
  CommandOutcome,
  PageRecord,
  TabRecord,
} from "../types";
import { runCommand } from "./cli";
import { clippedPage, pageOf } from "./page";
import { idsOf, tabsOf } from "./tabs";

export const NOT_INSTALLED = `${BRUVTAB_BINARY} is not on PATH — these tools drive a browser that is really open, through its browser extension`;

export const timeoutWords = (ms: number): string =>
  `${BRUVTAB_BINARY} did not answer in ${String(
    Math.round(ms / 1000),
  )}s — the browser has to be open with its extension connected`;

export const failedWords = (outcome: CommandOutcome): string =>
  `${BRUVTAB_BINARY} said: ${(outcome.stderr || outcome.stdout).trim()}`;

export const NO_CLIENT =
  "no browser client answered — open the browser with its BruvTab extension loaded, then read the tabs again";

export function statusOf(outcome: CommandOutcome): BrowserStatus | null {
  if (outcome.missing) return "missing";
  if (outcome.timedOut) return "timeout";
  if (outcome.code !== 0) return "failed";
  return null;
}

export async function runBruvtab(
  args: readonly string[],
  cwd: string = process.cwd(),
): Promise<CommandOutcome> {
  return runCommand({
    binary: BRUVTAB_BINARY,
    args: [FIREFOX_FLAG, ...args],
    timeoutMs: BRUVTAB_TIMEOUT_MS,
    cwd,
  });
}

export interface TabRead {
  tabs: TabRecord[];
  status: BrowserStatus;
  error: string;
}

export async function fetchTabs(cwd: string = process.cwd()): Promise<TabRead> {
  const outcome = await runBruvtab(["tabs", JSON_FLAG], cwd);
  const failure = statusOf(outcome);
  if (failure !== null)
    return {
      tabs: [],
      status: failure,
      error:
        failure === "missing"
          ? NOT_INSTALLED
          : failure === "timeout"
            ? timeoutWords(BRUVTAB_TIMEOUT_MS)
            : failedWords(outcome),
    };
  return { tabs: tabsOf(outcome.stdout), status: "ok", error: "" };
}

export async function fetchPage(
  kind: "text" | "html",
  tabId: string,
  maxChars: number,
  cwd: string = process.cwd(),
): Promise<{ page: PageRecord; error: string }> {
  const outcome = await runBruvtab([kind, tabId], cwd);
  const failure = statusOf(outcome);
  if (failure !== null)
    return {
      page: pageOf("", tabId),
      error:
        failure === "missing"
          ? NOT_INSTALLED
          : failure === "timeout"
            ? timeoutWords(BRUVTAB_TIMEOUT_MS)
            : failedWords(outcome),
    };
  return {
    page: clippedPage(pageOf(outcome.stdout, tabId), maxChars),
    error: "",
  };
}

/** The tabs a read covers: the ones named, or the open ones when none were named. */
export async function targetIds(
  asked: readonly string[],
  cwd: string = process.cwd(),
): Promise<{
  ids: string[];
  tabs: TabRecord[];
  status: BrowserStatus;
  error: string;
}> {
  const named = asked.map((id) => id.trim()).filter((id) => id !== "");
  if (named.length > 0)
    return { ids: named, tabs: [], status: "ok", error: "" };

  const read = await fetchTabs(cwd);
  return {
    ids: idsOf(read.tabs),
    tabs: read.tabs,
    status: read.status,
    error: read.error,
  };
}

export interface CloseSelection {
  args: string[];
  what: string;
  ids: number;
}

export function closeSelection(
  tabIds: readonly string[],
  playing: boolean,
  muted: boolean,
): CloseSelection {
  const named = tabIds.map((id) => id.trim()).filter((id) => id !== "");
  const args: string[] = ["close"];
  if (playing) args.push(PLAYING_FLAG);
  if (muted) args.push(MUTED_FLAG);
  args.push(...named);

  const what =
    named.length > 0
      ? `${named.length} named tab${named.length === 1 ? "" : "s"}`
      : playing && muted
        ? "every audible and muted tab"
        : playing
          ? "every audible tab"
          : "every muted tab";

  return { args, what, ids: named.length };
}
