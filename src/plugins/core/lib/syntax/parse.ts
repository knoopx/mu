import type { DiffToken } from "adwaita-gpuix";

import type { SourceLanguage } from "../languages/languages";
import { parseWithinBudget, parserFor } from "../languages/runtime";
import { linesOf, paintCodes } from "./paint";
import type { PaintAnswer, PaintAsk } from "./paintThread";

export const MAX_DOC_CHARS = 24_000;

const CACHE_LIMIT = 160;

const cache = new Map<string, DiffToken[][]>();

// The painter stands on a thread of its own. Reading a document is wasm work over
// every character of it, and a log of source rows asks for that work again whenever
// a row arrives: on the page's thread that is a window that will not answer, which
// is the whole cost of a long conversation.
let painter: Worker | null = null;
let painterMissing = false;

let nextAsking = 1;
const asking = new Map<number, (codes: Uint8Array | null) => void>();

function settle(id: number, codes: Uint8Array | null): void {
  const waiting = asking.get(id);
  if (waiting === undefined) return;
  asking.delete(id);
  waiting(codes);
}

function giveUpPainter(): void {
  const held = painter;
  painterMissing = true;
  painter = null;
  for (const [id] of asking) settle(id, null);
  held?.terminate();
}

function painterOf(): Worker | null {
  if (painterMissing) return null;
  if (painter !== null) return painter;

  try {
    const next = new Worker(new URL("./highlightWorker.ts", import.meta.url));
    next.onmessage = (event: MessageEvent<PaintAnswer>): void => {
      const answer = event.data;
      settle(answer.id, answer.codes ?? null);
    };
    next.onerror = (): void => giveUpPainter();

    // The painter holds a thread, and a thread holds the process: standing on its
    // own it would keep a window that was told to close alive.
    (next as unknown as { unref?: () => void }).unref?.();
    painter = next;
  } catch {
    // A thread cannot be opened here at all. The figures are then read the old
    // way, on this thread, and the page pays for it rather than losing its colour.
    painterMissing = true;
    painter = null;
  }

  return painter;
}

/**
 * The kinds of one document, or null when its language has no grammar.
 *
 * `undefined` answers that there is no painter to ask, which is the one case the
 * reading is done here instead.
 */
async function codesOf(
  text: string,
  language: SourceLanguage,
): Promise<Uint8Array | null | undefined> {
  const held = painterOf();
  if (held === null) return undefined;

  const id = nextAsking++;
  const ask: PaintAsk = { id, language, text };

  return new Promise((done) => {
    asking.set(id, done);
    held.postMessage(ask);
  });
}

async function codesHere(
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

export async function highlightLines(
  text: string,
  language: SourceLanguage,
): Promise<DiffToken[][] | null> {
  if (text === "" || text.length > MAX_DOC_CHARS) return null;

  const key = `${language}:${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  const asked = await codesOf(text, language);
  const codes = asked === undefined ? await codesHere(text, language) : asked;
  if (codes === null) return null;

  const lines = linesOf(text, codes);
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, lines);
  return lines;
}
