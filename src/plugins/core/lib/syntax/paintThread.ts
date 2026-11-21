import type { SourceLanguage } from "../languages/languages";

/**
 * What the page and the painter say to each other.
 *
 * The page names a document and the language it is written in; the painter answers
 * with one kind per character, or with nothing when the language has no grammar to
 * read it with.
 */
export interface PaintAsk {
  id: number;
  language: SourceLanguage;
  text: string;
}

export interface PaintAnswer {
  id: number;

  codes: Uint8Array | null;
}
