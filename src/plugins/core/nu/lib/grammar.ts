// The Nushell grammar, from the wasm the Lumis language package ships.
//
// Parsing is the whole reason this plugin exists: the snippet the model writes
// is read by tree-sitter-nu, the same grammar the Nushell website highlights
// with, and every node below that we do not evaluate is refused rather than
// guessed at. The environment is blank on purpose — there is no Nushell engine
// here, so nothing exists that this file and `commands.ts` do not name.
//
// One runtime loads it. The grammar stands in the core language table beside the
// sixteen source grammars, so the interpreter and the guardrails engine parse a
// pipeline with the same resident grammar: one wasm boot, one parser cache, one
// budget, and one grammar epoch to invalidate compiled queries against.
import { parseWithinBudget, parserFor } from "../../lib/languages/runtime";
import { MAX_SNIPPET_CHARS } from "../constants";

// A pipeline is bounded by MAX_SNIPPET_CHARS, so a parse has a small fixed shape
// to finish. The shared runtime budget is meant for source files; a whole snippet
// wants the wider window the interpreter used before.
const NU_PARSE_BUDGET_MS = 50;

/** Parses Nushell source, or refuses the snippet with the reason. */
export async function parseNu(
  source: string,
): Promise<{ tree: any; source: string }> {
  const parser = await parserFor("nu");
  if (parser === null) {
    throw new Error("the nu grammar failed to load");
  }
  const { tree } = parseWithinBudget(
    parser,
    source.slice(0, MAX_SNIPPET_CHARS),
    NU_PARSE_BUDGET_MS,
  );
  if (tree === null || tree.rootNode === undefined) {
    throw new Error("the nu grammar produced no tree");
  }
  return { tree, source };
}
