// The command side of a call: the pipeline's words become an argument bag, and
// a call's answer becomes a value.
//
// Any maker of commands can use these — a command written here, and the tools
// half through its `CommandSource` — because both directions are about commands,
// not about what stands behind them.
import { NuError, type NuCall, type NuParam } from "./api";
import { plainOf, type NuValue } from "../lib/values";

/**
 * `--owner mu --repo pi` becomes `{ owner, repo }`; a bare word fills the
 * parameter order the command stated, its required words first, which is what a
 * reader guessing at `github-file owner repo path` would expect.
 */
export function argsFor(
  name: string,
  params: readonly NuParam[],
  call: NuCall,
): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const [flag, value] of call.flags)
    args[flag] = typeof value === "boolean" ? value === true : plainOf(value);

  const declared = params.map((param) => param.name);
  // The required words fill first, then the rest, in the order the command stated
  // them. A name is counted once: without that, a required parameter would offer two
  // slots — one for its turn in front, one for its turn behind — and a word more than
  // the command has room for would be swallowed instead of refused.
  const wanted = [
    ...new Set([
      ...params.filter((param) => param.required).map((param) => param.name),
      ...declared,
    ]),
  ].filter((param) => !(param in args));

  for (const [index, value] of call.positional.entries()) {
    const key = wanted[index];
    if (key === undefined)
      throw new NuError(
        `too many words for ${name}: ${call.positional.length} given, ${wanted.length} left to fill`,
        declared.length === 0
          ? `${name} takes no words at all`
          : `the words it wants, in order: ${wanted.join(", ")}`,
      );
    args[key] = plainOf(value);
  }
  return args;
}

/**
 * The words of a call that carries no structured answer, whole: a tool that
 * declares no shape of its own answers with its text, and an answer that is
 * JSON among those words is still not guessed at — the snippet says `from
 * json` and gets a value, which is the same command it would use on any other
 * text.
 */
export function textAnswer(text: string): NuValue {
  return text === "" ? null : text;
}
