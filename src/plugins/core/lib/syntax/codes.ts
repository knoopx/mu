// The kinds of one document, read with its grammar.
//
// The painter thread and the thread that asked for it do the same job: load the
// grammar of a document, walk its tree, and answer one byte per character. Only
// the thread differs — the walk goes to the painter when one stands, and is done
// where the reading was asked when no thread opened — so the job is stated once.

import type { SourceLanguage } from "../languages/languages";
import { parseWithinBudget, parserFor } from "../languages/runtime";
import { paintCodes } from "./paint";

/**
 * One byte per character of a document, in the order `KIND_ORDER` states, or null
 * when its language has no grammar or the walk ran out of the parse budget.
 */
export async function codesFor(
  text: string,
  language: SourceLanguage,
): Promise<Uint8Array | null> {
  const parser = await parserFor(language);
  if (parser === null) return null;

  const parsed = parseWithinBudget(parser, text);
  const tree = parsed.tree;
  if (tree === null) return null;

  const codes = paintCodes(text, tree.rootNode);
  tree.delete();
  return codes;
}
