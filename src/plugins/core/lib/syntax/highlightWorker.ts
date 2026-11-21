import { parseWithinBudget, parserFor } from "../languages/runtime";
import type { SourceLanguage } from "../languages/languages";
import { paintCodes } from "./paint";
import type { PaintAnswer, PaintAsk } from "./paintThread";

/**
 * The painter thread.
 *
 * The parser is wasm, and the walk of its tree touches every character of the
 * document it read. Run on the page's own thread that is the window refusing to
 * answer for as long as a file takes to parse, which is what a log full of source
 * rows asks for every time another row arrives. Nothing is painted here: the
 * grammar is loaded, the tree is walked, and one byte per character goes back.
 */
interface PainterThread {
  postMessage(message: PaintAnswer): void;

  onmessage: ((event: MessageEvent<PaintAsk>) => void) | null;
}

const thread = globalThis as unknown as PainterThread;

async function codesOf(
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

async function answer(ask: PaintAsk): Promise<void> {
  const codes = await codesOf(ask.text, ask.language).catch((): null => null);
  thread.postMessage({ id: ask.id, codes });
}

thread.onmessage = (event: MessageEvent<PaintAsk>): void => {
  void answer(event.data);
};
