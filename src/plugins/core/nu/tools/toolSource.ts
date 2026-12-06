// What the app declares, as a source of commands.
//
// This is the bridge, and it runs one way: the tools half implements the commands
// half's `CommandSource`, and the commands half only ever calls `commands()`. So
// the commands folder never reads a declaration's schema or an answer's shape, and
// this file never decides what a command's name means in the pipeline — it only
// says which commands exist and what asking one does.
//
// Every command the app declares is a command here. There is no list of names
// under `nu`, and none is wanted: a command's definition — its name, its one line,
// its parameters, what it does — is written once, in the plugin that owns it, and
// `nu` reads that definition and nothing else. `help vcs-new` answers because the
// vcs plugin declares `vcs-new`, and it answers with the vcs plugin's own words.
//
// Two names are not commands, and neither is a judgement about what a command may
// do. `nu` is not a command of itself. And the names core refuses a session are
// refused here too, by that same one list, so a snippet cannot reach a name the
// app keeps from a session: the policy lives in `core/lib/agent/builtInTools.ts`
// and nowhere else. What a command then costs is whatever the app's own validation,
// hooks and guardrails cost, because asking a command is asking the app that call.
import { argsFor, textAnswer } from "../commands/args";
import { nuOf, type NuValue } from "../lib/values";
import {
  NuError,
  type CommandSource,
  type NuCommand,
  type NuParam,
} from "../commands/api";
import { guidelinesOf } from "./ownership";
import { PI_REFUSED_TOOL_NAMES } from "../../lib/agent/builtInTools";
import { NU_TOOL } from "../constants";
import type { DeclaredCommand, ToolSession } from "./session";

/** The commands this app declares, as the commands a snippet may name. */
export function toolSource(session: ToolSession): CommandSource {
  return { commands: () => commandsOf(session) };
}

// Refused once, in core, and refused every way a call can arrive.
const refusedNames = new Set(
  PI_REFUSED_TOOL_NAMES.map((name) => name.trim().toLowerCase()),
);

/** A name stands in the environment when its own plugin declared it. */
function isDeclared(name: string): boolean {
  const key = name.trim().toLowerCase();
  return key !== "" && key !== NU_TOOL && !refusedNames.has(key);
}

function commandsOf(session: ToolSession): NuCommand[] {
  const commands: NuCommand[] = [];
  for (const tool of session.tools) {
    if (!isDeclared(tool.name)) continue;
    const name = tool.name;
    // A command that declared the command api states its own parameters; a tool
    // still on the pi surface gets its schema read, and its JSON type words are
    // stated the way Nushell states them.
    const params = tool.params ?? paramsOf(tool);
    commands.push({
      name,
      summary: summaryOf(tool),
      category: session.owner(name),
      // The app declares it: the snippet names it, and the session runs it.
      kind: "declared",
      // What the plugin that owns this command states beside it, in its own
      // sentences. A callable tool carries what a call needs and nothing else,
      // so the words come from the host's registration, and `help <name>`
      // answers them.
      guidelines: guidelinesOf(name),
      params,
      run: async (call) =>
        answerOf(name, session.execute(name, argsFor(name, params, call))),
    });
  }
  return commands;
}

/** The command's one line is the tool's own one line. */
function summaryOf(tool: DeclaredCommand): string {
  // The tool's own one-line form is what `help` shows: the same words mu puts in
  // its Available tools section. Only a tool that declares none gets its
  // description cut, and then to one clause, not a paragraph.
  const snippet = (tool.promptSnippet ?? "").trim();
  if (snippet !== "") return snippet;
  const words = (tool.description ?? "").split(/\s+/).filter(Boolean);
  const clause = words.slice(0, 14).join(" ");
  return words.length > 14
    ? `${clause} …`
    : clause || (tool.label ?? tool.name);
}

/**
 * A tool's schema, stated the way `help commands` states parameters. The schema
 * speaks JSON's words for its types; Nushell states its own, so `integer` is
 * `int` and `boolean` is `bool` here, and a word Nushell does not answer to is
 * left as it stands.
 */
const NU_TYPE_WORDS: Record<string, string> = {
  integer: "int",
  number: "float",
  boolean: "bool",
  array: "list",
  object: "record",
};

function paramsOf(tool: DeclaredCommand): NuParam[] {
  const schema = (tool.parameters ?? {}) as {
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([name, shape]) => ({
    name,
    type:
      NU_TYPE_WORDS[String(shape?.type ?? "")] ??
      String(shape?.type ?? "any"),
    required: required.has(name),
    description: String(shape?.description ?? ""),
  }));
}

interface Block {
  type?: string;
  text?: string;
}

/**
 * What a tool call comes back as. The session answers
 * `{ toolCall, result: { content, details }, isError }`: the words of the answer
 * and the structured answer sit under `result`, and a refused call — an unknown
 * tool, a validation failure, a guardrail — rides the same shape with `isError`
 * set. Reading `content` off the top answers with nothing, which is how a
 * wrapped tool looked like a silent one. A session that already unwrapped its
 * answer is taken as well, for both.
 */
interface Outcome {
  result?: { content?: readonly Block[]; details?: unknown };
  content?: readonly Block[];
  details?: unknown;
  isError?: boolean;
}

const blocksOf = (outcome: Outcome): readonly Block[] =>
  outcome.result?.content ?? outcome.content ?? [];

/** The tool's words: its text blocks joined, or nothing. */
const textOf = (outcome: Outcome): string =>
  blocksOf(outcome)
    .map((block) => (block?.type === "text" ? (block.text ?? "") : ""))
    .join("\n")
    .trim();

/**
 * The tool's answer as a value the pipeline can shape. A tool is no different
 * from any other command here: a call that carries a structured answer wears it
 * in the shape the tool declared, and `nuOf` turns it into the value that
 * crosses the `|` — `vcs-log | get rows` shapes a log, `vcs-file-diff | get
 * diff` shapes a patch. A call that carries no shape of its own answers with
 * its words, whole, and an answer that is JSON among them is not guessed at. A
 * refusal is thrown either way, with the tool's own reason.
 */
async function answerOf(
  name: string,
  called: Promise<unknown>,
): Promise<NuValue> {
  const outcome = ((await called) ?? {}) as Outcome;
  const text = textOf(outcome);
  if (outcome.isError === true)
    throw new NuError(
      `${name} refused: ${(text.split("\n")[0] ?? "").slice(0, 200)}`,
      `${name} said: ${text.slice(0, 400)}`,
    );
  const box: { details?: unknown } = outcome.result ?? outcome;
  return box.details === undefined ? textAnswer(text) : nuOf(box.details);
}
