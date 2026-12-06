import { Type } from "typebox";

import { toolResult } from "../../lib/agent/toolText";
import type { Command } from "../../lib/plugin/manifest";
import {
  MAX_ANSWER_CHARS,
  MAX_ITEMS,
  MAX_SNIPPET_CHARS,
  MAX_STEPS,
  NU_ICON,
  NU_TOOL,
} from "../constants";
import { paintOf } from "../lib/answer";
import { programStarterFor } from "./programGateway";
import { sourceLanguageOf } from "../lib/language";
import { commandsForSnippet } from "../commands/environment";
import { loopInPipelineOf, runScript } from "../lib/eval";
import { parseNu } from "../lib/grammar";
import { NuError } from "../commands/api";
import { renderValue } from "../lib/render";
import { sessionFrom } from "./session";
import { toolSource } from "./toolSource";
import { isList, typeOf, type NuValue } from "../lib/values";
import type { NuFigure, NuStatus } from "../types";

const Parameters = Type.Object({
  snippet: Type.String({
    minLength: 1,
    maxLength: MAX_SNIPPET_CHARS,
    description:
      "One Nushell pipeline: elements joined by `|`, each a command that exists here. " +
      "Values are numbers, strings, bools, nothing, lists `[1 2]`, records `{a: 1}`, " +
      "ranges `1..3` and tables `[[n, v]; [a, 1]]`; `let` binds a name and `def` " +
      "defines a helper for this snippet only.",
  }),
});

export const nuTool: Command<typeof Parameters, NuFigure> = {
  name: NU_TOOL,
  icon: NU_ICON,
  // The one name this app declares to the model. Everything a plugin can do is a
  // command that plugin declares for itself, and it arrives here, in a snippet.
  label: "Run a Nushell pipeline",
  description:
    "Runs one Nushell-syntax pipeline over the commands this app declares. " +
    "`github-file`, `web-fetch`, `memory-search`, `vcs-log`, `vcs-new`, `symbols-find`, " +
    "`todos` and every other declared command are commands here, and their answer is a value the pipeline " +
    "can shape: `github-file owner repo path | get body`. The Nushell " +
    "commands are here as well, written for this environment: the filters (`where`, " +
    "`get`, `select`, `sort-by`, `group-by`, `uniq-by`, `zip`, `wrap`, `insert`, " +
    "`update`, `transpose`, `compact`, `enumerate`), the strings (`lines`, `split row`, " +
    "`split column`, `str join`, `str replace`, `str contains`), the math (`length`, " +
    "`math sum`, `math avg`, `math min`, `math max`), the formats (`from json`, " +
    "`from csv`, `from tsv`), and the files (`open`, `save`, `ls`, `path exists`). A file name with no " +
    "folder in it is read beside the folder mu runs in, an absolute path is taken as " +
    "written, and `open` answers the shape its name says — `.json`, `.jsonl`, `.csv`, " +
    "`.tsv` become values, and `--raw` keeps the words. A caret starts a program the way Nushell does it — `^bun run typecheck` — with the value the pipeline carries on its stdin and what the program wrote on stdout as the value of the last element. The person is asked before any program starts: a guardrail stands on every caret call, the refusal names `guardrails-permit`, and the snippet runs once they stand that guard down for one call. What is still refused: `http`, " +
    "`sys`, `ps`, `$env` and `$nu` — a name that is not a command here is " +
    "refused, and the refusal lists the ones that are. `help commands` answers the same " +
    "list as a value, and `help <name>` answers one command: its line, its family, its plugin's own advice and " +
    "the words it takes. A command the app declares runs the way the app runs it: the " +
    "same validation, hooks and guardrails apply. mu's own built-in commands run inside " +
    "this process, so no guardrail sees them — which is why " +
    "`save` keeps Nushell's rule that a file already there is not replaced unless the " +
    "snippet says `--force`. Every command this app declares stands here, and each one " +
    "states itself in its own words: `help commands` answers the set and `help <name>` " +
    "one command's words. This folder's change stack is written through them — `vcs-new` " +
    "opens the change the work lands on, and `vcs-describe`, `vcs-squash`, " +
    "`vcs-file-split` and `vcs-hunk-split` rewrite it on the person's own words. The " +
    "names this app refuses a session are refused here too, and `nu` is not a command of " +
    "itself.",
  promptSnippet: "Shape a command's answer with one Nushell pipeline",
  promptGuidelines: [
    "Read the refusal for the command names. A guess at a Nushell command that is not a " +
      "command here is the most common mistake, and the error answers with the whole set.",
    "Ask `help commands` once when the set is unknown, and `help <name>` for the words one " +
      "command takes, rather than guessing at a call and reading its validation failure.",
    "A command asks once, so shape its answer in the pipeline rather than asking the " +
      "same command twice.",
    "One snippet, one question: the answer is the snippet's last value, so end with the " +
      "element whose value you want and let the rest feed it.",
    "A file is read once and shaped after: `open rows.csv | get size | math sum` parses " +
      "the shape the name says, and `open notes.md --raw` is the way to read it as words. " +
      "`save` will not replace a file that stands there — say `--force` to replace it or " +
      "`--append` to write after it.",
    "A caret call starts a program the way Nushell does it — `^bun run typecheck` — and the " +
      "person is asked before anything starts: the refusal names `guardrails-permit`, " +
      "and the snippet runs once the person stands that guard down for one call.",
    'Open the change before the work: `vcs-new "feat(vcs): read the fold as one change"` is a ' +
      "command here, and the stack files every edit that follows on the change it opens.",
  ],

  parameters: Parameters,

  async execute(toolCallId, params, signal, onUpdate, ctx) {
    const snippet = params.snippet ?? "";
    // The session behind this call: its tools, and its own way to run one. The
    // tools half hands them over as a source of commands; the commands half never
    // sees a tool.
    const session = sessionFrom(ctx, signal);
    const commands = commandsForSnippet([toolSource(session)]);
    const available = commands.names();

    // The files this snippet read, in the order it read them. This is the only
    // basis there is for naming the language its answer words are written in,
    // so it stands for the whole run and is never guessed at afterwards.
    const opened: string[] = [];
    try {
      const { tree } = await parseNu(snippet);
      // A loop standing where the shell will not take one is refused under the
      // shell's own words, not as a parse failure: the snippet parsed, and what it
      // says is something this pipeline cannot hold.
      const looped = loopInPipelineOf(tree);
      if (looped !== null) return refused(snippet, available, looped);
      if (tree.rootNode.hasError)
        return refused(
          snippet,
          available,
          "the snippet does not parse as Nushell — one pipeline per snippet, and check the pipes and the brackets",
        );

      const { value, steps } = await runScript(tree, {
        commands,
        // The turn's own stop press: Escape halts the snippet, and it has to
        // halt the program the snippet started too. Without it the signal ends
        // here, the program runs on past the press, and the only thing that
        // stops it is the timeout.
        signal,
        // A caret starts a program only past the person at the window.
        startProgram: programStarterFor(toolCallId),
        maxSteps: MAX_STEPS,
        maxItems: MAX_ITEMS,
        onRead: (path) => opened.push(path),
      });

      const figure = figureOf({
        snippet,
        value,
        steps,
        commands: available,
        reads: [...opened],
      });
      return toolResult(
        figure.text === "" && figure.cells.length === 0 && figure.rows === 0
          ? "The snippet ran and answered with nothing."
          : renderValue(value, MAX_ANSWER_CHARS),
        figure,
      );
    } catch (error: unknown) {
      const refusal =
        error instanceof NuError
          ? `${error.message}${error.hint === undefined ? "" : ` — ${error.hint}`}`
          : error instanceof Error
            ? error.message
            : String(error);
      return refused(snippet, available, refusal);
    }
  },
};

function figureOf(asked: {
  snippet: string;
  value: NuValue;
  steps: number;
  commands: string[];
  reads: string[];
}): NuFigure {
  const paint = paintOf(asked.value);
  const status: NuStatus =
    asked.value === null ||
    (isList(asked.value) && asked.value.items.length === 0)
      ? "empty"
      : "ok";
  return {
    status,
    kind: typeOf(asked.value),
    steps: asked.steps,
    rows: paint.rows,
    shown: paint.shown,
    head: paint.head,
    cells: paint.cells,
    index: paint.index,
    header: paint.header,
    text: paint.text,
    // A page of words is read in colours only when the run can say which files
    // it came from, and every one of those files says the same language.
    source: paint.text === "" ? "" : sourceLanguageOf(asked.reads),
    commands: asked.commands,
    snippet: asked.snippet,
    error: "",
  };
}

function refused(snippet: string, commands: string[], reason: string) {
  return toolResult(`The snippet did not run: ${reason}`, {
    status: "failed",
    kind: "nothing",
    steps: 0,
    rows: 0,
    shown: 0,
    head: [],
    cells: [],
    index: false,
    header: false,
    text: "",
    source: "",
    commands,
    snippet,
    error: reason,
  } satisfies NuFigure);
}
