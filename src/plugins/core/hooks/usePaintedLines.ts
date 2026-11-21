// The colours of a block of source, read off the drawing thread.
//
// Reading a block is wasm work over every character of it, so it never stands
// on the thread that draws: the plate shows the words at once and puts the
// colours on when the reading answers. A plate that keeps answering with the
// same words asks once, because the reading is keyed by block and language and
// `lib/syntax/parse.ts` holds what it has already read.
import { useEffect, useMemo, useState } from "react";
import type { DiffToken } from "adwaita-gpuix";
import type { SourceLanguage } from "../lib/languages/languages";
import { highlightLines } from "../lib/syntax/parse";

/**
 * One list of runs per line, or null — null while the colours are still being
 * read, and null for good when the language has no grammar or the block is too
 * big to read. A plate handed null draws its words in one ink.
 */
export function usePaintedLines(
  text: string,
  language: SourceLanguage | null,
): DiffToken[][] | null {
  const [lines, setLines] = useState<DiffToken[][] | null>(null);
  // The block and its language, in one word: it is what the reading is keyed
  // on, so a plate that keeps its words does not ask for their colours again.
  const key = useMemo(
    () => (language === null ? "" : `${language}\u0000${text}`),
    [text, language],
  );
  useEffect(() => {
    if (language === null || text === "") {
      setLines((previous) => (previous === null ? previous : null));
      return;
    }
    let live = true;
    void highlightLines(text, language)
      .then((next) => {
        if (live) setLines(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key]);
  return lines;
}
