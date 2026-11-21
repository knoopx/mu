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
 * inside a word or a string is no such node, so it is no program.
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
        if (name !== "") {
          const args = node.children
            .filter(
              (child: any) =>
                child.text !== "^" && child.type !== "cmd_identifier",
            )
            .map((child: any) => child.text)
            .join(" ");
          if (!found.some((call) => call.program === name))
            found.push({ program: name, args });
        }
      }
    }
  }
  for (const child of node.children) walkOf(child, found);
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

/** The programs a pipeline starts, in the order it starts them. */
export async function programsOf(
  snippet: string,
): Promise<ProgramCall[]> {
  const parser = await parserFor("nu");
  if (parser === null) return [];
  const { tree } = parseWithinBudget(parser, snippet);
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
  const calls = await programsOf(snippet);
  const programs = calls.map((call) => call.program);
  if (calls.length === 0) return { blocked: "", programs, cleared: [] };
  const session = guardrailsStore.sessionId;
  for (const call of calls) {
    const program = call.program;
    const key = programKey(program);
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
  noteGuardRelease(toolCallId, programs);
  return { blocked: "", programs, cleared: programs };
}
