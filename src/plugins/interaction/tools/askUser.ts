import type {
  AgentToolResult,
  AgentToolUpdateCallback,
  ExtensionToolContext,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { Command } from "../../core/lib/plugin/manifest";
import { ASK_COMMAND_NAME } from "../constants";
import {
  assertUniqueOptionLabels,
  assertUniqueQuestions,
  buildPlainTextPrompt,
  normalizeQuestions,
} from "../lib/normalize";
import { askStore } from "../lib/store";
import type { AskUserDetails, AskUserParams, AskUserAnswer } from "../types";

function nonEmptyString(description: string) {
  return Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description,
  });
}

const AskOptionSchema = Type.Object({
  label: nonEmptyString(
    "A few plain words naming this choice, returned verbatim as the selected value. A narrow " +
      "left column draws it and cuts it off, so keep it short, and never write an id, a hash or " +
      "a letter. List the recommended option first and suffix its label with ' (Recommended)'.",
  ),
  description: nonEmptyString(
    "The full sentence for this choice: what it does and what it costs. The wide right pane " +
      "shows it for the highlighted option, so it carries the detail the label cannot. No code " +
      "names, paths or identifiers.",
  ),
});

const AskQuestionSchema = Type.Object({
  id: nonEmptyString(
    "Stable id for this question, echoed verbatim in the answer so the model can map the selection back.",
  ),
  question: nonEmptyString("One short sentence asking what to do"),
  context: nonEmptyString(
    "The one or two sentences the person needs in order to choose. No file lists, no patch text, " +
      "no background dump.",
  ),
  options: Type.Array(AskOptionSchema, {
    minItems: 1,
    description:
      "List of options for the user to choose from (required, at least one; each option needs a label and a description)",
  }),
  allowMultiple: Type.Boolean({
    description:
      "Allow selecting multiple options for this question (required; true only for a genuine multi-select, otherwise false)",
  }),
});

const AskUserParametersSchema = Type.Object({
  questions: Type.Array(AskQuestionSchema, {
    minItems: 1,
    description: "One or more questions to ask the user, answered in order",
  }),
});

function buildToolResult(
  answers: AskUserAnswer[],
  cancelled: boolean,
): AgentToolResult<AskUserDetails> {
  if (cancelled) {
    return {
      content: [
        { type: "text", text: JSON.stringify({ answers, cancelled: true }) },
      ],
      details: { answers, cancelled: true },
    };
  }
  return {
    content: [{ type: "text", text: JSON.stringify({ answers }) }],
    details: { answers, cancelled: false },
  };
}

async function executeAskUser(
  ctx: ExtensionToolContext,
  signal: AbortSignal | undefined,
  params: AskUserParams,
  onUpdate: AgentToolUpdateCallback<AskUserDetails> | undefined,
): Promise<AgentToolResult<AskUserDetails>> {
  void ctx;
  const normalized = normalizeQuestions(params);

  assertUniqueQuestions(normalized);
  assertUniqueOptionLabels(normalized);

  if (!askStore.hasUi) throw new Error(buildPlainTextPrompt(normalized));

  const { answers, cancelled } = await askStore.run(
    normalized,
    signal,
    (text, details) =>
      onUpdate?.({ content: [{ type: "text", text }], details }),
  );

  return buildToolResult(answers, cancelled);
}

export const askUserCommand: Command<
  typeof AskUserParametersSchema,
  AskUserDetails
> = {
  name: ASK_COMMAND_NAME,
  icon: "help",
  label: "Ask User",
  description:
    "Asks the person at the window one or more multiple-choice questions, and returns the " +
    "chosen options. Every field is required. Each question has an `id`, which the answer " +
    "repeats, the `question` text, the `context` a person needs to answer, and `options`, each " +
    "with a `label` and a `description`. `allowMultiple` is true only when several answers make " +
    "sense. Questions are answered in order. Each answer gives the chosen labels in `selected` " +
    "and any words the person typed in `custom`. A call with a missing field, a question with no " +
    "options, or an option with no label is refused. The call waits for the answer. If the person " +
    "cancels, the answer says `cancelled: true` and holds no selection. Put the recommended " +
    "option first, and write ' (Recommended)' at the end of its label.",
  promptSnippet:
    "Ask the user one or more multiple-choice questions (answered in order) in the app's composer and receive their selections",
  promptGuidelines: [
    "Use ask-user when the request is ambiguous, when a decision belongs to the person at the " +
      "window, or when several options are all valid.",
    "Ask the questions of one decision in a single call. They are answered in order.",
    "Fill every field. `id`, `question`, `context`, `options` with a `label` and a `description` " +
      "each, and `allowMultiple`. A missing field fails the call.",
    "Give each question an `id` the answer can be read against, and put the recommended option " +
      "first with ' (Recommended)' at the end of its label.",
    "The answer's `answers` array repeats each `id`, with the chosen labels in `selected` and " +
      "words the person typed in `custom`.",
    "Write every option in the reply as a numbered list, `1. label - description`. The question " +
      "box covers the composer and closes, so the reply is the record a person answers from later.",
    "Ask about the next move with options. A ranked list of concrete moves, each saying what it " +
      "produces, is the question. A question that asks for direction with no options is not.",
    "Split each choice between the two columns: the label names it in a few plain words that fit " +
      "the narrow left column, and the description states what it does and what it costs in the " +
      "wide right pane. An identifier in the label — a change id, a commit hash, a letter, a " +
      "variable name — names nothing to the person, and the question failed.",
    "Keep `context` to the one or two sentences the choice turns on. A diff, a file list or a " +
      "listing of revisions does not help anyone choose.",
    "A cancelled call is not an answer. `cancelled: true` with no selections means write the " +
      "numbered options in the reply and stop. Do not choose one yourself.",
  ],

  executionMode: "sequential",
  parameters: AskUserParametersSchema,

  async execute(_toolCallId, params, signal, onUpdate, ctx) {
    return executeAskUser(ctx, signal, params, onUpdate);
  },
};
