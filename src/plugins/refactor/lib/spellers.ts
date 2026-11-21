import { languageOfPath, readSource } from "../../core/lib/languages/source";
import { EDIT_LANGUAGES, MAX_REWRITE_FILES } from "../constants";
import { everyFile } from "./files";
import { turn } from "../../core/lib/files/projectWalk";
import { mentionCount } from "./mentions";
import { SKIP_WORDS, type SourceFile } from "./parse";
import { inScope } from "./scope";
import type { RefactorSkippedRow } from "../types";

export interface Spellers {
  files: SourceFile[];
  skipped: RefactorSkippedRow[];
  scanned: number;
  truncated: boolean;
}

// Every file that spells the word at all, read once and kept as text. The parse
// is the expensive part, so each caller parses these in its own way rather than
// making the walk guess what it is looking for.
export async function spellersOf(
  root: string,
  word: string,
  scope = "",
): Promise<Spellers> {
  const listed = everyFile(root);
  const files: SourceFile[] = [];
  const skipped: RefactorSkippedRow[] = [];
  let scanned = 0;
  let truncated = false;

  for (const path of listed.paths) {
    const absolute = `${root}/${path}`;
    const language = languageOfPath(absolute);
    if (language === null) continue;

    const read = readSource(absolute);
    if (!read.ok) continue;
    if (mentionCount(read.text, word) === 0) continue;

    scanned += 1;
    if (!inScope(path, scope)) continue;

    if (!EDIT_LANGUAGES.includes(language)) {
      skipped.push({ file: path, why: SKIP_WORDS.unsupported });
      continue;
    }

    if (files.length >= MAX_REWRITE_FILES) {
      truncated = true;
      break;
    }

    files.push({
      path,
      absolute,
      language,
      text: read.text,
      bytes: read.bytes,
    });

    await turn();
  }

  return { files, skipped, scanned, truncated: truncated || listed.truncated };
}
