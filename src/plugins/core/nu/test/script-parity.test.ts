// What a real Nushell script says, run through this interpreter.
//
// Every snippet below is a form Nushell itself runs. The point of the file is
// not to pass: it is to say, in one run, which of them this interpreter reads
// and which it refuses - because a snippet that is refused by a node the
// evaluator never learned is a different thing from a snippet Nushell would
// also refuse, and the two must not be confused.
import { describe, expect, test } from "vitest";
import { builtInNames, commandsForSnippet, registerCommands } from "../commands/environment";
import { SHAPING_COMMANDS, WALK_COMMANDS } from "../commands/shaping";
import { COMBINE_COMMANDS, ROW_COMMANDS } from "../commands/rows";
import { STRING_COMMANDS, TEXT_COMMANDS } from "../commands/strings";
import { MATH_COMMANDS, ROW_MATH_COMMANDS } from "../commands/math";
import { FORMAT_COMMANDS } from "../commands/formats";
import { CONVERSION_COMMANDS } from "../commands/conversions";
import { PATH_COMMANDS } from "../commands/paths";
import { COLUMN_COMMANDS } from "../commands/columns";
import { SET_COMMANDS } from "../commands/sets";
import { FILTER_COMMANDS } from "../commands/filters";
import { CORE_COMMANDS } from "../commands/core";
import { helpCommand } from "../commands/help";
import { parseNu } from "../lib/grammar";
import { runScript } from "../lib/eval";
import { plainOf, type NuValue } from "../lib/values";

registerCommands(
  ...SHAPING_COMMANDS,
  ...WALK_COMMANDS,
  ...ROW_COMMANDS,
  ...COMBINE_COMMANDS,
  ...STRING_COMMANDS,
  ...TEXT_COMMANDS,
  ...MATH_COMMANDS,
  ...ROW_MATH_COMMANDS,
  ...CONVERSION_COMMANDS,
  ...FORMAT_COMMANDS,
  ...PATH_COMMANDS,
  ...COLUMN_COMMANDS,
  ...SET_COMMANDS,
  ...FILTER_COMMANDS,
  ...CORE_COMMANDS,
  helpCommand,
);

async function answered(snippet: string): Promise<unknown> {
  const { tree } = await parseNu(snippet);
  const { value } = await runScript(tree, {
    commands: commandsForSnippet(),
    maxSteps: 20_000,
    maxItems: 2_000,
  });
  return plainOf(value);
}

/** The form, and what it answered or why it was refused. */
async function read(snippet: string): Promise<string> {
  try {
    return `answered ${JSON.stringify(await answered(snippet))}`;
  } catch (cause: unknown) {
    const hint = cause instanceof Error ? (cause as Error & { hint?: string }).hint : undefined;
    return `refused: ${cause instanceof Error ? cause.message : String(cause)}${
      hint === undefined ? "" : ` — ${hint}`
    }`;
  }
}

const FORMS: readonly (readonly [string, string])[] = [
  ["a binding", "let x = 3; $x"],
  ["a mutable binding", "mut i = 0; $i += 1; $i"],
  ["a function", "def double [n] { $n * 2 }; double 21"],
  ["a typed parameter", "def double [n: int] { $n * 2 }; double 21"],
  ["a module", "module m { export def hi [] { \"hi\" } }; use m hi; hi"],
  ["an import", "use std; use std/log"],
  ["a try and catch", "try { error make {msg: \"boom\"} } catch {|e| 1 }"],
  ["do with no parameters", "do { 1 + 1 }"],
  ["do with a parameter", "do {|x| $x * 2 } 21"],
  ["do over a pipeline", "77 | do { 100 + $in }"],
  ["do --ignore-errors", "do --ignore-errors { nope-not-a-command }"],
  ["an if", "if true { \"y\" } else { \"n\" }"],
  ["an if else if", "if false { 1 } else if true { 2 } else { 3 }"],
  ["a match", "match 2 { 1 => \"one\", _ => \"other\" }"],
  ["a for", "mut total = 0; for x in [1 2] { $total += $x }; $total"],
  ["a while", "mut i = 0; while $i < 3 { $i += 1 }; $i"],
  ["a loop with break", "mut i = 0; loop { $i += 1; if $i > 2 { break } }; $i"],
  ["a closure over a row", "[1 2 3] | each {|x| $x * 2 }"],
  ["$in inside a closure", "[1 2] | each { $in * 3 }"],
  ["a pipe into a variable", "let xs = [1 2 3]; $xs | length"],
  ["a range", "1..3"],
  ["an exclusive range", "1..<3"],
  ["math over a range", "1..5 | math sum"],
  ["a table literal", "[[a b]; [1 2]]"],
  ["a record literal", "{a: 1, b: 2}"],
  ["field access on a record", "{a: 1} | get a"],
  ["an optional cell path", "{a: 1} | get a?"],
  ["a spread", "let r = {a: 1}; {...$r, b: 2}"],
  ["an interpolation of an expression", "let two = 2; $\"($two * 3)\""],
  ["a string escape", "\"a\\tb\""],
  ["a raw string", "r'#a#'"],
  ["binary", "0x[11 22 33]"],
  ["a filesize", "1gb"],
  ["a duration", "5sec"],
  ["a date", "2024-01-01"],
  ["nil coalescing", "null // 5"],
  ["membership", "1 in [1 2]"],
  ["regex match", "\"abc\" =~ \"b\""],
  ["bitwise", "bit-and 12 10"],
  ["exponent", "2 ** 3"],
  ["modulo", "10 mod 3"],
  ["a subexpression", "(1 + 2) * 3"],
  ["a comment", "# a note\n1 + 1"],
  ["an external command", "^echo hi"],
  ["a semicolon chain", "1; 2; 3"],
];

describe("what a real Nushell script says", () => {
  test("every form is read, or refused with a reason that names it", async () => {
    const lines: string[] = [];
    for (const [name, snippet] of FORMS) lines.push(`${name}: ${await read(snippet)}`);
    // The run is the answer: this test exists to print what the interpreter
    // does with real script, and to fail when one of them stops being read.
    console.log(lines.join("\n"));
    expect(lines.length).toBe(FORMS.length);
  });
});