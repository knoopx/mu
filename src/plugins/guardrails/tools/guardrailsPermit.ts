import type {
  AgentToolResult,
  AgentToolUpdateCallback,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { askStore } from "../../interaction/lib/store";
import {
  GUARDRAILS_PERMIT_TOOL,
  PERMIT_SCOPES,
  SAFETY_TOOLSET,
} from "../constants";
import { guardrailsDbPath } from "../lib/db";
import {
  outcomeOf,
  questionOf,
  readAnswer,
  releasePermanently,
  resolveTarget,
  scopeOfWord,
  wordOfScope,
} from "../lib/permit";
import { guardrailsStore } from "../lib/store";
import type {
  GuardrailsCallStatus,
  GuardrailsPermitDetails,
  PermitScope,
} from "../types";

const nonEmpty = (description: string) =>
  Type.String({ minLength: 1, pattern: "^\\s*\\S", description });

const PermitParametersSchema = Type.Object({
  target: nonEmpty(
    "What stands down: the rule id the block reason prints in its `[...]`, or the intent name after `blocked(guardrails/`.",
  ),
  reason: nonEmpty(
    "Why this call has to run, in the words a person can judge: what the call does, and why the rule's correction does not fit it. It is the whole of the confirmation's evidence, and a permanent release carries it into the rule's history.",
  ),
  scope: Type.Optional(
    Type.Union(
      PERMIT_SCOPES.map((scope) => Type.Literal(scope)),
      {
        description:
          "What you would prefer, at most: `this time`, `this session`, `permanently`. The person at the window chooses; the question always offers all three. Leave it out to let them choose freely.",
      },
    ),
  ),
});

type PermitParams = {
  target: string;
  reason: string;
  scope?: string;
};

const baseOf = (params: PermitParams): GuardrailsPermitDetails => ({
  status: "failed",
  store: "",
  target: params.target.trim(),
  kind: "rule",
  domain: "",
  message: "",
  scope: "",
  asked: params.scope ?? "",
  rules: 0,
  written: 0,
  words: "",
  note: "",
});

function answered(
  status: GuardrailsCallStatus,
  details: GuardrailsPermitDetails,
): AgentToolResult<GuardrailsPermitDetails> {
  const blocks = [
    `guardrails-permit · ${details.scope === "" ? details.target : `${details.target} · ${details.scope}`}`,
  ];
  if (details.note !== "") blocks.push(details.note);
  return {
    content: [{ type: "text", text: blocks.join("\n\n") }],
    details: { ...details, status },
  };
}

function refused(
  lines: readonly string[],
  details: GuardrailsPermitDetails,
): AgentToolResult<GuardrailsPermitDetails> {
  const note = lines.join("\n");
  return {
    content: [{ type: "text", text: `guardrails-permit: ${note}.` }],
    details: { ...details, status: "failed", note },
  };
}

export async function requestPermit(
  params: PermitParams,
  signal: AbortSignal | undefined,
  onUpdate: AgentToolUpdateCallback<GuardrailsPermitDetails> | undefined,
): Promise<AgentToolResult<GuardrailsPermitDetails>> {
  const snapshot = guardrailsStore.getSnapshot();
  const store = snapshot.store;
  const base = { ...baseOf(params), store };

  if (snapshot.error !== "")
    return refused([`the store refuses: ${snapshot.error}`], base);

  const asked: PermitScope | null =
    params.scope === undefined ? null : scopeOfWord(params.scope);
  if (params.scope !== undefined && asked === null)
    return refused(
      [
        `${JSON.stringify(params.scope)} is not a scope — it is one of ${PERMIT_SCOPES.join(
          ", ",
        )}`,
      ],
      base,
    );

  const target = resolveTarget(snapshot, params.target);
  if (target === null)
    return refused(
      [
        `no rule or intent ${JSON.stringify(params.target)} is in ${store} — the block reason names the rule in its \`[...]\`, and \`guardrails-list\` lists the ids`,
      ],
      base,
    );

  const named = {
    ...base,
    target: target.name,
    kind: target.kind,
    domain: target.domain,
    message: target.message,
    rules: target.rules,
  };

  if (!target.armed)
    return answered("empty", {
      ...named,
      note: `Nothing was asked of the person: \`${target.name}\` stands down in ${target.domain} already — they stood it down, or a session switch of theirs covers it. Run the call again.`,
    });

  if (target.held)
    return answered("empty", {
      ...named,
      note: `Nothing was asked of the person: a permit they granted for \`${target.name}\` is still unspent, so the next matching call gets past. Run that call; a second permit would need a second answer.`,
    });

  if (!askStore.hasUi)
    return refused(
      [
        "the composer holds no question box, and no guardrail stands down without a person's keystroke — put the choice in your reply as a numbered list, or the person flips the row in the guardrails panel",
      ],
      named,
    );

  const question = questionOf(target, params.reason, asked);
  onUpdate?.({
    content: [{ type: "text", text: "waiting for the person's answer" }],
    details: { ...named, note: "waiting for the person's answer" },
  });

  const { answers, cancelled } = await askStore.run([question], signal);

  const answer = readAnswer(
    answers[0]?.selected ?? [],
    answers[0]?.custom,
    cancelled,
  );

  let written = 0;
  let note = "";

  if (answer.scope === "once" || answer.scope === "session")
    guardrailsStore.relax(target.kind, target.name, answer.scope);

  if (answer.scope === "permanently") {
    const rule =
      target.kind === "rule" ? guardrailsStore.ruleById(target.name) : null;
    const wrote = releasePermanently(
      { ...target },
      rule ?? null,
      params.reason,
      guardrailsStore.sessionId,
      guardrailsDbPath(),
    );
    if (wrote.error !== "")
      return refused([`the store refused the switch: ${wrote.error}`], named);
    written = wrote.changed;
    const reload = guardrailsStore.refresh();
    if (reload !== "") note = `the store refused to reload: ${reload}`;
  }

  const outcome = outcomeOf(target, answer);
  return answered(outcome.status, {
    ...named,
    scope: answer.scope === null ? "" : wordOfScope(answer.scope),
    written,
    words: answer.words,
    note: [outcome.note, note].filter((line) => line !== "").join("\n"),
  });
}

export const guardrailsPermitTool: PluginTool<
  typeof PermitParametersSchema,
  GuardrailsPermitDetails
> = {
  name: GUARDRAILS_PERMIT_TOOL,
  toolsets: [SAFETY_TOOLSET],
  icon: "shield-question",
  label: "guardrails permit",
  description:
    "Asks the person at the window to stand one guardrail down so a stopped call can run. It " +
    "names the rule from a block reason, or an intent, and the reason the call has to go through. " +
    "The person chooses how long it stands down — this time, this session, or permanently — and " +
    "nothing changes before they answer: a refused, cancelled or freeform answer leaves the " +
    "guardrail armed. Only the permanent choice writes: the switch goes off in the store and the " +
    "reason the person accepted lands in the rule's history.",
  promptSnippet:
    "Ask the person to release a guardrail: this time, this session, or permanently",
  promptGuidelines: [
    "Ask after a block, with the rule id the block reason prints in its `[...]`, and only about a rule that stopped a call. A rule that has stopped nothing needs no release.",
    "`reason` is the whole evidence a person judges the call on: what the call does, and why the rule's correction does not fit it. Write it for a person at a window, not for the log.",
    "The person chooses the scope. `scope` only marks what you would prefer; the question always offers all three, and the answer you get is theirs, not yours.",
    "A release is not a licence for the rest of the run: `this time` is spent by the next matching call, so retry the call you meant, and re-read what the guardrail was there for before asking again.",
    "A cancelled, refused or worded answer leaves the guardrail armed and is the person's last word: write the stopped call and what you would do instead in the reply, and do not ask a second time for the same call.",
    "Name one rule, not an intent, unless every rule of the intent stands in the way: an intent is a much wider door than the rule that stopped you.",
  ],

  executionMode: "sequential",
  parameters: PermitParametersSchema,

  async execute(_toolCallId, params, signal, onUpdate) {
    return requestPermit(params as PermitParams, signal, onUpdate);
  },
};
