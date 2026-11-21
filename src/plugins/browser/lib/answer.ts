import {
  blocks,
  clipText,
  counted,
  partsLine,
  tableOf,
} from "../../core/lib/agent/toolText";
import {
  ANSWER_TITLE_CHARS,
  ANSWER_URL_CHARS,
  MAX_VALUE_CHARS,
} from "../constants";
import type { BrowserFigure, TabRecord } from "../types";
import { NO_CLIENT } from "./bridge";
import { pageBlockOf } from "./page";
import { browserLabelOf } from "./tabs";

const TAB_NOTE =
  "the tab id is what browser-text, browser-html, browser-navigate and browser-close take";

function failureOf(figure: BrowserFigure): string {
  if (figure.error !== "") return figure.error;
  return NO_CLIENT;
}

function tabRowsOf(
  tabs: readonly TabRecord[],
): Record<string, string | number>[] {
  return tabs.map((tab, at) => ({
    rank: at + 1,
    tab: tab.id,
    title: clipText(tab.title, ANSWER_TITLE_CHARS),
    url: clipText(tab.url, ANSWER_URL_CHARS),
    playing: tab.playing ? "yes" : "",
    muted: tab.muted ? "yes" : "",
  }));
}

function tabsAnswerOf(figure: BrowserFigure): string {
  if (figure.status !== "ok" && figure.status !== "empty")
    return failureOf(figure);
  if (figure.tabs.length === 0) return NO_CLIENT;

  return blocks(
    `${figure.browser} has ${counted(figure.tabs.length, "tab")} open`,
    tableOf(tabRowsOf(figure.tabs)),
    figure.omitted > 0
      ? `${counted(figure.omitted, "tab")} not listed — raise limit`
      : "",
    TAB_NOTE,
  );
}

function openAnswerOf(figure: BrowserFigure): string {
  if (figure.status !== "ok") return failureOf(figure);
  return blocks(
    `opened ${counted(figure.opened, "tab")}${
      figure.window === "" ? "" : ` in window ${figure.window}`
    }`,
    TAB_NOTE,
  );
}

function closeAnswerOf(figure: BrowserFigure): string {
  if (figure.status !== "ok") return failureOf(figure);
  return `${counted(figure.closed, "tab")} closed — ${figure.value}`;
}

function navigateAnswerOf(figure: BrowserFigure): string {
  if (figure.status !== "ok") return failureOf(figure);
  return `tab ${figure.tab} now shows ${figure.url}`;
}

function pagesAnswerOf(figure: BrowserFigure): string {
  if (figure.status !== "ok" && figure.status !== "empty")
    return failureOf(figure);
  if (figure.pages.length === 0) return NO_CLIENT;

  const bodies = figure.pages.map((page) => pageBlockOf(page, figure.limit));
  return blocks(
    `${counted(figure.pages.length, "tab")} read, ${String(
      figure.limit,
    )} characters each at most:`,
    bodies.join("\n\n"),
    figure.omitted > 0
      ? `${counted(figure.omitted, "tab")} left unread — name them by id to read those instead`
      : "",
  );
}

function evalAnswerOf(figure: BrowserFigure): string {
  if (figure.status !== "ok") return failureOf(figure);
  return blocks(
    partsLine(
      "the page answered",
      figure.tab === "" ? "the active tab" : figure.tab,
    ),
    clipText(
      figure.value === "" ? "(no answer)" : figure.value,
      MAX_VALUE_CHARS,
    ),
  );
}

function screenshotAnswerOf(figure: BrowserFigure): string {
  if (figure.status !== "ok") return failureOf(figure);
  return `wrote ${figure.path} — a screenshot of tab ${
    figure.tab === "" ? "the visible one" : figure.tab
  }, ${String(Math.round(figure.bytes / 1024))} kB`;
}

function bookmarksAnswerOf(figure: BrowserFigure): string {
  if (figure.status === "missing" || figure.status === "failed")
    return failureOf(figure);
  if (figure.bookmarks.length === 0)
    return figure.query === ""
      ? "the profile holds no bookmarks"
      : `no bookmark matches ${JSON.stringify(
          figure.query,
        )} — the match is a word inside the title or the URL`;

  return blocks(
    `${counted(figure.bookmarks.length, "bookmark")} matching ${JSON.stringify(
      figure.query,
    )}, newest first`,
    tableOf(
      figure.bookmarks.map((row, at) => ({
        rank: at + 1,
        title: clipText(row.title, ANSWER_TITLE_CHARS),
        url: clipText(row.url, ANSWER_URL_CHARS),
        domain: row.domain,
        added: row.added,
      })),
    ),
    `mu read ${figure.database}`,
  );
}

function historyAnswerOf(figure: BrowserFigure): string {
  if (figure.status === "missing" || figure.status === "failed")
    return failureOf(figure);
  if (figure.history.length === 0)
    return `no visited page matches ${JSON.stringify(
      figure.query,
    )} — the match is a word inside the URL or the title`;

  return blocks(
    `${counted(figure.history.length, "page")} visited matching ${JSON.stringify(
      figure.query,
    )}, most recent first`,
    tableOf(
      figure.history.map((row, at) => ({
        rank: at + 1,
        url: clipText(row.url, ANSWER_URL_CHARS),
        title: clipText(row.title, ANSWER_TITLE_CHARS),
        last_visited: row.lastVisited,
        visits: row.visits,
      })),
    ),
    `mu read ${figure.database}`,
  );
}

export function answerOf(figure: BrowserFigure): string {
  switch (figure.action) {
    case "tabs":
      return tabsAnswerOf(figure);
    case "open":
      return openAnswerOf(figure);
    case "close":
      return closeAnswerOf(figure);
    case "navigate":
      return navigateAnswerOf(figure);
    case "text":
    case "html":
      return pagesAnswerOf(figure);
    case "eval":
      return evalAnswerOf(figure);
    case "screenshot":
      return screenshotAnswerOf(figure);
    case "bookmarks":
      return bookmarksAnswerOf(figure);
    default:
      return historyAnswerOf(figure);
  }
}
