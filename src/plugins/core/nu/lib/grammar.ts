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
//
// The window is wall clock, and wall clock is a scheduling window rather than a
// bound on the work: the grammar over four thousand characters of source is a few
// hundred microseconds of CPU, and a machine running a suite in parallel forks can
// leave this one unscheduled for longer than fifty milliseconds in the middle of a
// parse. At fifty the same snippet parsed one way when the machine was idle and
// another when it was busy — the last words of a half-read pipeline read on as a
// command of their own — and that is the one thing a shell that answers a snippet
// must not do. A thousand milliseconds is still far under anything a person waits
// on, and the character cap is what really bounds the parse.
const NU_PARSE_BUDGET_MS = 1_000;

/** Parses Nushell source, or refuses the snippet with the reason. */
export async function parseNu(
  source: string,
): Promise<{ tree: any; source: string }> {
  const parser = await parserFor("nu");
  if (parser === null) {
    throw new Error("the nu grammar failed to load");
  }
  const { tree, timedOut } = parseWithinBudget(
    parser,
    source.slice(0, MAX_SNIPPET_CHARS),
    NU_PARSE_BUDGET_MS,
  );
  // A parse the budget cut short answers with the tree it had reached, and a tree
  // that stops mid-pipeline is not the snippet that was written. So a cut-short
  // parse is refused here, and is never handed to the evaluator to be answered
  // from: the snippet either parses whole or it does not run.
  if (timedOut) {
    throw new Error(
      "the nu grammar ran out of its parse window before the snippet was read",
    );
  }
  if (tree === null || tree.rootNode === undefined) {
    throw new Error("the nu grammar produced no tree");
  }
  return { tree, source };
}
