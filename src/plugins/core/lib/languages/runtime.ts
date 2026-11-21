import { readFileSync } from "node:fs";
import { Language, Parser } from "web-tree-sitter";

import { CORE_WASM_PATH, grammarAssetOf } from "./grammar";
import type { SourceLanguage } from "./languages";

export const PARSE_BUDGET_MS = 25;

export type LanguagePhase = "idle" | "loading" | "ready" | "failed";

export interface LanguageRuntimeState {
  phase: LanguagePhase;
  error?: string;

  bootMs: number;

  grammars: string[];
}

let boot: Promise<void> | undefined;
let bootMs = 0;
let epoch = 0;
let phase: LanguagePhase = "idle";
let failure: string | undefined;

const grammars = new Map<SourceLanguage, Language>();
const parsers = new Map<SourceLanguage, Parser>();
const listeners = new Set<(state: LanguageRuntimeState) => void>();

function stateOf(): LanguageRuntimeState {
  return {
    phase,
    ...(failure === undefined ? {} : { error: failure }),
    bootMs,
    grammars: [...grammars.keys()],
  };
}

export function subscribeRuntime(
  listener: (state: LanguageRuntimeState) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publish(next: LanguagePhase, error?: string): void {
  phase = next;
  failure = error;
  const state = stateOf();
  for (const listener of listeners) listener(state);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readAsset(path: string): Uint8Array {
  return new Uint8Array(readFileSync(path));
}

function bootOnce(): Promise<void> {
  if (boot !== undefined) return boot;
  publish("loading");
  const started = performance.now();
  boot = Parser.init({
    wasmBinary: readAsset(CORE_WASM_PATH),
  })
    .then(() => {
      bootMs = Math.round(performance.now() - started);
      publish("ready");
    })
    .catch((error: unknown) => {
      boot = undefined;
      bootMs = Math.round(performance.now() - started);
      publish("failed", messageOf(error));
    });
  return boot;
}

export async function warmRuntime(
  languages: readonly SourceLanguage[] = [],
): Promise<LanguageRuntimeState> {
  await bootOnce();
  if (phase !== "ready") return stateOf();
  for (const language of languages) {
    await loadGrammar(language).catch(() => undefined);
  }
  return stateOf();
}

export async function loadGrammar(
  language: SourceLanguage,
): Promise<Language | null> {
  const cached = grammars.get(language);
  if (cached !== undefined) return cached;
  const asset = grammarAssetOf(language);
  if (asset === undefined) return null;
  await bootOnce();
  if (phase !== "ready") return null;
  try {
    const loaded = await Language.load(readAsset(asset));
    grammars.set(language, loaded);

    epoch += 1;
    publish("ready");
    return loaded;
  } catch (error) {
    publish("failed", `${language} grammar: ${messageOf(error)}`);
    return null;
  }
}

export function grammarEpoch(): number {
  return epoch;
}

export function residentGrammar(language: SourceLanguage): Language | null {
  return grammars.get(language) ?? null;
}

export async function parserFor(
  language: SourceLanguage,
): Promise<Parser | null> {
  const grammar = await loadGrammar(language);
  if (grammar === null) return null;
  return residentParser(language, grammar);
}

export function residentParser(
  language: SourceLanguage,
  grammar: Language | null = residentGrammar(language),
): Parser | null {
  if (grammar === null) return null;
  const cached = parsers.get(language);
  if (cached !== undefined) return cached;
  const parser = new Parser();
  parser.setLanguage(grammar);
  parsers.set(language, parser);
  return parser;
}

export interface BudgetedParse {
  tree: ReturnType<Parser["parse"]>;

  timedOut: boolean;
}

export function parseWithinBudget(
  parser: Parser,
  source: string,
  budgetMs = PARSE_BUDGET_MS,
): BudgetedParse {
  const deadline = performance.now() + budgetMs;
  let timedOut = false;
  const tree = parser.parse(source, null, {
    progressCallback: () => {
      if (performance.now() <= deadline) return undefined;
      timedOut = true;
      return true as unknown as void;
    },
  });
  return { tree: tree ?? null, timedOut };
}
