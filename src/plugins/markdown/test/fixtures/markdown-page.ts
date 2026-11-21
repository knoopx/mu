import type { TranscriptItem } from "../../../core/lib/agent/transcriptState";
import { MARKDOWN_EDIT_TOOL, MARKDOWN_WRITE_TOOL } from "../../constants";
import { documentAnswerOf } from "../../lib/answer";
import { applyChanges, figureOf } from "../../lib/buffer";
import type { Edit } from "../../../core/lib/utils/edits";
import type { DocumentFigure } from "../../types";
import {
  answer,
  ran,
  usage,
  userTurn,
} from "../../../../../test/fixtures/turn";

export const RELEASE_NOTES = [
  "# Nightsky 0.4 — release notes",
  "",
  "The pane draws a document now, and nothing else is asked of it.",
  "",
  "## Added",
  "",
  "- `markdown` — a document on a buffer, drawn as a page above the conversation",
  "- the page is set at a reading measure, centred in the pane",
  "- the bar over the page states its lines and words",
  "",
  "## Fixed",
  "",
  "- a long README no longer opens as one paragraph of escaped markup",
  "- a refused change leaves the page standing, with the reason said over it",
  "",
  "## Known issues",
  "",
  "- tables wider than the reading measure scroll sideways, as they should",
].join("\n");

export const RELEASE_EDITS: Edit[] = [
  {
    find: "The pane draws a document now, and nothing else is asked of it.",
    replace:
      "The pane draws the document — the markup on the buffer, and nothing else.",
  },
  { find: "the page", replace: "the pane" },
];

export const WRITE_FIGURE: DocumentFigure = figureOf(RELEASE_NOTES);

const moved = applyChanges(RELEASE_NOTES, RELEASE_EDITS);

export const EDIT_FIGURE: DocumentFigure = figureOf(moved.text, moved.results);

export const MARKDOWN_WRITE_ITEM: TranscriptItem = ran(
  "c-md-write",
  MARKDOWN_WRITE_TOOL,
  { markup: RELEASE_NOTES },
  documentAnswerOf(WRITE_FIGURE),
  8 * 60_000,
  { details: WRITE_FIGURE },
);

export const MARKDOWN_EDIT_ITEM: TranscriptItem = ran(
  "c-md-edit",
  MARKDOWN_EDIT_TOOL,
  { changes: RELEASE_EDITS },
  documentAnswerOf(EDIT_FIGURE),
  10 * 60_000,
  { details: EDIT_FIGURE },
);

export const MARKDOWN_PAGE_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-release-note",
    "write the 0.4 release notes as a document, then fix the two lines I flagged",
    6,
  ),
  MARKDOWN_WRITE_ITEM,
  MARKDOWN_EDIT_ITEM,
  {
    ...answer(
      "a-release-note",
      "The notes are on the buffer and the pane is drawing them as a page. Added covers the pane, the reading measure and the bar's figures; Fixed says what a long README used to look like. The opening line is rewritten — the second change stood in three places, so it did not land and that phrase is exactly as it was.",
    ),
    usage: usage(18_900, 2_140, 0, 10, 12),
  },
];
