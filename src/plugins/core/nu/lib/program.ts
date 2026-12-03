// The program a caret call starts.
//
// A caret is how Nushell spells "not a command: a program". The word under the
// caret names the program, and every word after it is an argument of that
// program, in argv order. Nothing runs through a shell, so a quote never
// re-splits a word and a flag stays the word the snippet spelled. The value the
// pipeline carries is written to stdin as words, and what the program wrote on
// stdout is the value of the stage, so `^bun run typecheck | lines | where …`
// shapes it like any other answer.
//
// Nothing in this file decides what may run. Permission stands in front of the
// call: the guardrails engine reads this same pipeline tree, and its rule on a
// caret call refuses the snippet until the person at the window stands that rule
// down for one call (`guardrails-permit`). And when the guard holds nothing
// about the call — an empty store, a grammar that failed to load, a pipeline
// nobody wrote a query for — the person is asked at the start of the program
// itself: `tools/programGateway.ts` stands in front of `appStarter`, puts the
// program and its words in the composer, and fails closed with no window to ask
// in. This file only starts a program the person let through.
import {
  ProgramCancelledError,
  ProgramMissingError,
  runProgram,
} from "../../../../utils/runProgram";
import { NuError } from "../commands/api";
import {
  MAX_PROGRAM_ERROR_CHARS,
  MAX_PROGRAM_OUTPUT_CHARS,
  PROGRAM_TIMEOUT_MS,
} from "../constants";
import { isList, plainOf, type NuValue } from "./values";

/** What a program was asked with. */
export interface ProgramAsked {
  command: string;
  args: readonly string[];
  /** The words written to stdin, or nothing at all. */
  stdin?: string;
}

/** What a program answered. */
export interface ProgramAnswer {
  stdout: string;
  stderr: string;
  code: number | null;
}

/** How a program gets started. The app runner answers this by default, and a
 * test stands in one of its own, so a snippet can prove the words it hands a
 * program without starting anything. */
export type ProgramStarter = (
  asked: ProgramAsked,
  signal?: AbortSignal,
) => Promise<ProgramAnswer>;

/** The app runner: the same spawn every other program mu starts goes through. */
export const appStarter: ProgramStarter = async (asked, signal) => {
  const out = await runProgram({
    command: asked.command,
    args: asked.args,
    subject: `^${asked.command}`,
    stdin: asked.stdin,
    signal,
    timeoutMs: PROGRAM_TIMEOUT_MS,
    maxOutputBytes: MAX_PROGRAM_OUTPUT_CHARS,
  });
  return { stdout: out.stdout, stderr: out.stderr, code: out.code };
};

/** The value that arrives on stdin, as words: one line for every row of a list,
 * and a record in the shape JSON states. */
export function wordsOf(value: NuValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (isList(value)) return value.items.map(wordsOf).join("\n");
  // A record reaches the program as JSON of the data it carries, not as JSON of
  // the tag the engine wraps it in.
  return JSON.stringify(plainOf(value));
}

const cut = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max)}…`;

/** Starts the program and answers the words it wrote. A program that came back
 * non-zero is a refusal, and the words it wrote ride the hint: the reason the
 * run failed is the part the snippet needs, and a check that failed on its own
 * terms still says why. */
export async function startExternal(
  asked: ProgramAsked,
  input: NuValue,
  starter?: ProgramStarter,
  signal?: AbortSignal,
): Promise<string> {
  // Nothing here starts a program on its own. The environment that runs a snippet
  // hands over the starter, and the app hands over the one that stands behind the
  // guardrail on a caret call; without one, a caret names a program that is not
  // there to be had.
  if (starter === undefined)
    throw new NuError(
      "external commands are not available",
      "the app starts a caret program only through the guard it stands on the call",
    );
  const stdin =
    input === null || input === undefined ? undefined : wordsOf(input);
  let answer: ProgramAnswer;
  try {
    answer = await starter({ ...asked, stdin }, signal);
  } catch (cause: unknown) {
    if (cause instanceof ProgramMissingError)
      throw new NuError(
        `${asked.command} is not on PATH`,
        "a caret names a program the machine holds, and the words after it are its arguments",
      );
    if (cause instanceof ProgramCancelledError)
      throw new NuError(
        `^${asked.command} was stopped before it answered`,
        `it had ${String(Math.round(PROGRAM_TIMEOUT_MS / 1000))} s to finish`,
      );
    throw new NuError(
      `^${asked.command} could not run: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
    );
  }
  if (answer.code !== 0)
    throw new NuError(
      `^${asked.command} exited with code ${String(answer.code ?? "a signal")}`,
      cut(
        [answer.stdout, answer.stderr]
          .filter((part) => part.trim() !== "")
          .join("\n"),
        MAX_PROGRAM_ERROR_CHARS,
      ),
    );
  return cut(answer.stdout, MAX_PROGRAM_OUTPUT_CHARS);
}
