// Every program a pipeline starts goes past the person, inside the guardrails.
//
// A caret names a program outside mu. This file owns that door: it parses the
// same pipeline the rules are read from, takes the programs it starts, and puts
// each one to the person as allow or block — this time, this session,
// permanently. A decision already written answers without asking again, in either
// direction, and a block is written down like an allow so the call stops before
// it reaches the person a second time.
//
// With no window to ask in the answer is block. A program nobody allowed is a
// program that was not allowed, and that holds when the rule set is empty, when
// the grammar failed to load, and when nobody wrote a query for the shape.
import { parseWithinBudget, parserFor } from "../../core/lib/languages/runtime";
import { noteGuardRelease } from "../../core/nu/lib/guardRelease";
import { NU_SNIPPET_INPUT_KEY } from "../constants";
import { askStore } from "../../interaction/lib/store";
import {
  choiceOfLabel,
  decisionFor,
  gateStoreError,
  gateQuestionOf,
  keepChoice,
  labelOf,
  type GateChoice,
} from "./gate";
import { guardrailsStore } from "./store";

export const GATE_WRITE_REASON = "answered in the guardrails gate";
export const BLOCK_MARK = "blocked(guardrails/external)";

// The window a gate parse gets: the same one the interpreter gives a snippet,
// because a gate that reads a shorter tree than the interpreter does clears a
// different set of programs than the snippet starts.
const NU_GATE_BUDGET_MS = 1_000;

/** An answer the store refused to keep, by key: the next ask about that
 * program names it, so a person who chose this session learns the store said no
 * rather than being asked as though they had never answered.
 */
const unkept = new Map<string, string>();

/** The key a program is decided under, and the block reason names it. */
export const programKey = (program: string): string => program.trim();

export interface ProgramCall {
  /** The program a caret names. */
  readonly program: string;
  /** The words that stand after it, as the pipeline writes them. */
  readonly args: string;
}

/**
 * Walks the tree for the nodes that reach outside mu: a command carrying the
 * caret token, with the program named among its words. A caret that stands only
 * inside a word or a string is no such node, so it is no program. Every start is
 * listed, twice for a program a snippet starts twice: a clearance is spent by
 * one start, so the gate has to know how many there are.
 */
const walkOf = (node: any, found: ProgramCall[]): void => {
  if (node.type === "command") {
    const caret = node.children.some((child: any) => child.text === "^");
    if (caret) {
      const head = node.children.find(
        (child: any) => child.type === "cmd_identifier",
      );
      if (head !== undefined) {
        const name = unquote(head.text);
        if (name !== "")
          found.push({ program: name, args: argsOf(node, head) });
      }
      // A breaker folds the far side into this command's arguments, caret and
      // all: `^a && ^b` is one command node holding two starts, and the gate has
      // to clear both or the second is refused as a program nobody answered for.
      found.push(...farSidesOf(node));
    }
  }
  for (const child of node.children) walkOf(child, found);
};

/** The words that stand after a command's head, up to the first breaker or the
 * first far-side caret: the line the gate reads a pattern over. */
const argsOf = (node: any, head: any): string => {
  const args: string[] = [];
  for (const child of node.children) {
    if (child === head || child.type === "^") continue;
    if (child.type === "val_string" && startsOutside(child)) break;
    args.push(child.text);
  }
  return args.join(" ");
};

/** True when a word is a breaker or a far-side caret, not an argument. */
const startsOutside = (child: any): boolean => {
  const text = child.text.trim();
  return text === "&&" || text === "||" || text.startsWith("^");
};

/** The programs a breaker folds into a command's arguments, in the order the
 * snippet starts them. */
const farSidesOf = (node: any): ProgramCall[] => {
  const found: ProgramCall[] = [];
  const kids: any[] = node.children;
  for (let at = 0; at < kids.length; at += 1) {
    const child = kids[at];
    if (child.type !== "val_string") continue;
    const text = child.text.trim();
    if (!text.startsWith("^")) continue;
    const name = unquote(text.slice(1));
    if (name === "") continue;
    const args: string[] = [];
    for (let next = at + 1; next < kids.length; next += 1) {
      const after = kids[next];
      if (after.type === "val_string" && after.text.trim().startsWith("^"))
        break;
      args.push(after.text);
    }
    found.push({ program: name, args: args.join(" ") });
  }
  return found;
};

const unquote = (word: string): string => {
  const apostrophe = String.fromCharCode(39);
  const first = word.charAt(0);
  const last = word.charAt(word.length - 1);
  const quoted =
    (first === "\"" && last === "\"") ||
    (first === apostrophe && last === apostrophe);
  return word.length > 1 && quoted ? word.slice(1, -1) : word;
};

/** The programs a pipeline starts, in the order it starts them — one entry per
 * start, so a program started twice stands twice. */
export async function programsOf(
  snippet: string,
): Promise<ProgramCall[]> {
  const parser = await parserFor("nu");
  if (parser === null) return [];
  // The same window the interpreter parses with. A gate that reads a tree the
  // budget cut short reads half a pipeline and clears half the programs, and the
  // far half is then refused as a program nobody answered for.
  const { tree, timedOut } = parseWithinBudget(parser, snippet, NU_GATE_BUDGET_MS);
  if (timedOut)
    throw new Error(
      "the nu grammar ran out of its parse window before the snippet was read",
    );
  if (tree === null || tree.rootNode === undefined) return [];
  const found: ProgramCall[] = [];
  walkOf(tree.rootNode, found);
  tree.delete();
  return found;
}

export interface ExternalVerdict {
  /** Empty when every program the call starts stands cleared. */
  blocked: string;
  /** Every program the pipeline starts, decided or not. */
  programs: string[];
  /** The programs cleared for this call, in the order they stand cleared. */
  cleared: string[];
}

const NOTHING_CLEARED = (
  blocked: string,
  programs: string[],
): ExternalVerdict => ({ blocked, programs, cleared: [] });

/** The snippet a call carries, which is the only thing the gate reads. */
export const snippetOf = (
  input: Record<string, unknown> | undefined,
): string => {
  const value = input?.[NU_SNIPPET_INPUT_KEY];
  return typeof value === "string" ? value : "";
};

/**
 * Puts every program the pipeline starts to the person, and answers for the
 * call. One block stops the whole call: a pipeline that starts a refused program
 * is not a pipeline that runs its other half.
 */
export async function gateExternalPrograms(
  snippet: string,
  toolCallId: string,
  signal?: AbortSignal,
): Promise<ExternalVerdict> {
  let calls: ProgramCall[];
  try {
    calls = await programsOf(snippet);
  } catch (cause: unknown) {
    // A pipeline the gate could not read clears nothing, and nothing cleared is
    // a block: the snippet is refused before it reaches a program.
    return {
      blocked: `the pipeline was not read, so no program in it stands cleared: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
      programs: [],
      cleared: [],
    };
  }
  // One clearance per start. A snippet that starts the same program twice is
  // asked about it once and cleared twice, so the second start is not refused as
  // a program nobody answered for.
  const starts = calls.map((call) => call.program);
  const programs = [...new Set(starts)];
  if (calls.length === 0) return { blocked: "", programs, cleared: [] };
  const session = guardrailsStore.sessionId;
  const asked = new Set<string>();
  for (const call of calls) {
    const program = call.program;
    const key = programKey(program);
    if (asked.has(key)) continue;
    asked.add(key);
    // A pattern is read over the whole line the caret starts: the program and
    // the words that follow it.
    const line =
      call.args === "" ? call.program : `${call.program} ${call.args}`;
    let choice: GateChoice | null = decisionFor(key, line, session);
    if (choice === null) {
      if (!askStore.hasUi)
        return NOTHING_CLEARED(
          `^${program} was not started: no window stands here to ask, and a program outside mu needs the person at the window to allow it`,
          programs,
        );
      const answer = await askStore.run(
        [
          gateQuestionOf(
            `Run ${program}?`,
            `A pipeline asked mu to start \`${program}\`, a program outside mu. mu runs the pipeline; the program does what the program does.`,
            "It reads and writes this machine as it likes, and mu cannot undo what it did. Esc blocks this call and decides nothing.",
              unkept.get(key) ?? gateStoreError(),
          ),
        ],
        signal,
      );
      const chosen = choiceOfLabel(answer.answers[0]?.selected[0] ?? "");
      if (answer.cancelled || chosen === null)
        return NOTHING_CLEARED(
          `^${program} was refused at the window: no choice was made, so nothing outside mu starts`,
          programs,
        );
      const kept = keepChoice(key, chosen, `^${program}`, GATE_WRITE_REASON, session);
      if (kept !== "") unkept.set(key, kept);
      else unkept.delete(key);
      choice = chosen;
    }
    if (choice.action === "block")
      return NOTHING_CLEARED(
        `^${program} stands blocked (${labelOf(choice)}), so the snippet is refused`,
        programs,
      );
  }
  noteGuardRelease(toolCallId, starts);
  return { blocked: "", programs, cleared: starts };
}
