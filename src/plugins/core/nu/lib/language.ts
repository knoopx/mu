// The language a page of answer words is written in.
//
// A snippet that opens a file answers with the file itself, and the run knows
// which files it read: a file command says the path it read them at. That is
// the whole basis for a name here — nothing is guessed from the words
// themselves. So the rule is strict: every file the run read has to name the
// one language this app has a grammar for, or the page is read in one ink.
import { languageOfPath } from "../../lib/languages/source";

/** The one language every file the run read is written in, or `""`. */
export function sourceLanguageOf(paths: readonly string[]): string {
  let named = "";
  for (const path of paths) {
    const language = languageOfPath(path);
    if (language === null) return "";
    if (named === "") named = language;
    else if (named !== language) return "";
  }
  return named;
}
