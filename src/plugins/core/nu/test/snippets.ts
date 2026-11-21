// Running a snippet over the commands a family file exports.
//
// The families are tested through the interpreter rather than by calling each
// command with a hand-built call: the flags, the closures and the bare words a
// command reads are the interpreter's doing, and half the bugs worth catching live
// there — a switch that ate the word after it, a two-word name that resolved to its
// first word.
import { NuError } from "../commands/api";
import { commandsForSnippet, sourceOf } from "../commands/environment";
import { runScript } from "../lib/eval";
import { parseNu } from "../lib/grammar";
import { plainOf, type NuValue } from "../lib/values";
import type { NuCommand } from "../commands/api";

/** One snippet, run in an environment holding just these commands. */
export async function ranWith(
  snippet: string,
  commands: readonly NuCommand[],
  /** The run keeps the path of every file its commands read. */
  onRead?: (path: string) => void,
): Promise<NuValue> {
  const { tree } = await parseNu(snippet);
  const { value } = await runScript(tree, {
    commands: commandsForSnippet([sourceOf(commands)]),
    maxSteps: 20_000,
    maxItems: 2_000,
    ...(onRead === undefined ? {} : { onRead }),
  });
  return value;
}

/** One snippet, answered as plain data: what the rows and records read as. */
export async function answered(
  snippet: string,
  commands: readonly NuCommand[],
): Promise<unknown> {
  return plainOf(await ranWith(snippet, commands));
}

/** One snippet's refusal, as words. */
export async function refusedWith(
  snippet: string,
  commands: readonly NuCommand[],
): Promise<string> {
  try {
    const value = await ranWith(snippet, commands);
    return `it ran, and answered ${JSON.stringify(plainOf(value))}`;
  } catch (cause: unknown) {
    if (cause instanceof NuError)
      return `${cause.message}${cause.hint === undefined ? "" : ` — ${cause.hint}`}`;
    return cause instanceof Error ? cause.message : String(cause);
  }
}
