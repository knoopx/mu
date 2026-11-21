import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  GUARDRAILS_LIST_TOOL,
  GUARDRAILS_PERMIT_TOOL,
  MAX_REVISION_ROWS,
  MAX_RULE_ROWS,
  SAFETY_TOOLSET,
} from "../constants";
import { ruleRevisionsOf } from "../lib/read";
import { reportTable, yesNo } from "../lib/report";
import { guardrailsStore } from "../lib/store";
import type {
  GuardrailRuleRevision,
  GuardrailsListDetails,
  GuardrailsSnapshot,
  StoredGuardrailRule,
} from "../types";

const RulesParametersSchema = Type.Object({
  domain: Type.Optional(
    Type.String({
      minLength: 1,
      pattern: "^\\s*\\S",
      description:
        "List one policy intent's rules, for example `packages`. Leave it out to list the intents and their sizes.",
    }),
  ),
  rule: Type.Optional(
    Type.String({
      minLength: 1,
      pattern: "^\\s*\\S",
      description:
        "One rule id, printed whole: its query, its capture, its filters and its message.",
    }),
  ),
  filter: Type.Optional(
    Type.String({
      minLength: 1,
      pattern: "^\\s*\\S",
      description:
        "Keep the rules whose id, domain or message holds this word. A substring, matched case-insensitively.",
    }),
  ),
  history: Type.Optional(
    Type.Boolean({
      description:
        "With `rule`: its versions, newest first, each with the reason it was written.",
    }),
  ),
});

const storeName = (): string => guardrailsStore.getSnapshot().store;

// Every answer carries the intents the store holds, each with how many rules and
// cases stand in it and whether it is armed: a reader sees the shape of the store
// before asking one intent for its rules.
function domainRowsOf(
  snapshot: GuardrailsSnapshot,
): GuardrailsListDetails["domains"] {
  return snapshot.domains.map((domain) => ({
    name: domain.name,
    armed: guardrailsStore.isArmed(domain.name),
    rules: guardrailsStore.rulesIn(domain.name).length,
    cases: countCases(domain.name),
  }));
}

function refused(
  note: string,
  extra: Partial<GuardrailsListDetails> = {},
): AgentToolResult<GuardrailsListDetails> {
  const scope = guardrailsStore.getSnapshot();
  return {
    content: [{ type: "text", text: `guardrails-list: ${note}.` }],
    details: {
      status: "failed",
      store: scope.store,
      domain: "",
      rule: "",
      query: "",
      domains: domainRowsOf(scope),
      rules: [],
      revisions: [],
      shown: 0,
      omitted: 0,
      note,
      ...extra,
    },
  };
}

function countCases(domain: string): number {
  return guardrailsStore.cases().filter((entry) => entry.domain === domain)
    .length;
}

function gradedBy(id: string, domain: string): number {
  return guardrailsStore
    .cases()
    .filter(
      (entry) =>
        entry.domain === domain &&
        (entry.expected.reason_contains ?? "").includes(id),
    ).length;
}

const holds = (rule: StoredGuardrailRule, word: string): boolean =>
  `${rule.id} ${rule.domain} ${rule.message}`
    .toLowerCase()
    .includes(word.toLowerCase());

const gradingOf = (
  rule: StoredGuardrailRule,
): { cases: number; graded: boolean } => ({
  cases: countCases(rule.domain),
  graded: gradedBy(rule.id, rule.domain) > 0,
});

const ruleRowsOf = (rules: readonly StoredGuardrailRule[]) =>
  rules.map((rule) => ({
    id: rule.id,
    domain: rule.domain,
    armed: guardrailsStore.isRuleArmed(rule.domain, rule.id),
    version: rule.version,
    ordinal: rule.ordinal,
    language: rule.language,
    message: rule.message,
    capture: rule.capture ?? "",
    query: rule.query,
    filters: (rule.filters ?? []).length,
    ...gradingOf(rule),
  }));

const revisionRowsOf = (revisions: readonly GuardrailRuleRevision[]) =>
  revisions.map((revision) => ({
    version: revision.version,
    action: revision.action,
    writeReason: revision.writeReason,
    at: new Date(revision.createdAt).toISOString().slice(0, 10),
    message: revision.message ?? "",
  }));

function ruleText(
  rule: StoredGuardrailRule,
  revisions: readonly GuardrailRuleRevision[],
): string {
  const grading = gradingOf(rule);
  return [
    `guardrails-list · rule ${rule.id} · ${rule.domain}`,
    [
      `place ${String(rule.ordinal)} in ${rule.domain}`,
      `armed ${yesNo(
        guardrailsStore.isRuleArmed(rule.domain, rule.id),
      )} (the person's switch: \`${GUARDRAILS_PERMIT_TOOL}\` asks them to stand it down)`,
      `version ${String(rule.version)}`,
      `grammar ${rule.language}`,
    ].join(" · "),
    `message: ${rule.message}`,
    reportTable(
      ["part", "value"],
      [
        ["query", rule.query],
        ["capture", rule.capture ?? "(first capture)"],
        ...(rule.tools ?? []).map((tool) => ["tool", tool]),
        ...(rule.fields ?? []).map((field) => ["field", field]),
        ...(rule.filters ?? []).map((filter, index) => [
          `filter ${String(index + 1)}`,
          [
            filter.regex,
            filter.capture === undefined
              ? "marked node"
              : `capture ${filter.capture}`,
            filter.flags === undefined ? "" : `flags ${filter.flags}`,
            filter.not === true ? "must NOT match" : "must match",
          ]
            .filter((part) => part !== "")
            .join(" · "),
        ]),
      ],
    ),
    "",
    grading.cases === 0
      ? `nothing grades this rule — ${rule.domain} holds no cases. Write a block-* case and an ok-* case with \`guardrails-fixture-update\`, then run \`guardrails-test\`.`
      : gradedBy(rule.id, rule.domain) === 0
        ? `no case in ${rule.domain} pins this rule id in its \`reason_contains\`, so the suite proves the domain and not this rule.`
        : "",
    revisions.length === 0
      ? ""
      : reportTable(
          ["ver", "action", "when", "reason", "message then"],
          revisions.map((revision) => [
            String(revision.version),
            revision.action,
            new Date(revision.createdAt).toISOString().slice(0, 10),
            revision.writeReason,
            revision.message ?? "",
          ]),
        ),
  ]
    .filter((block) => block !== "")
    .join("\n\n");
}

function domainText(): string {
  const domains = guardrailsStore.getSnapshot().domains;
  return [
    `guardrails-list · intents in ${storeName()}`,
    reportTable(
      ["domain", "armed", "rules", "cases"],
      domains.map((domain) => [
        domain.name,
        yesNo(guardrailsStore.isArmed(domain.name)),
        String(guardrailsStore.rulesIn(domain.name).length),
        String(countCases(domain.name)),
      ]),
    ),
    `Pass \`domain\` for one intent's rules, or \`rule\` for one rule whole. Only the person's keystroke arms or removes a row (ctrl+shift+g); \`${GUARDRAILS_PERMIT_TOOL}\` asks them to stand one down for a call.`,
  ].join("\n\n");
}

function domainRulesText(
  domain: string,
  rules: readonly StoredGuardrailRule[],
): string {
  const armed = guardrailsStore.isArmed(domain);
  return [
    `guardrails-list · ${domain} · ${armed ? "armed" : "disarmed"}`,
    reportTable(
      ["ord", "id", "arm", "ver", "grammar", "filters", "cases", "message"],
      rules.map((rule) => [
        String(rule.ordinal),
        rule.id,
        yesNo(guardrailsStore.isRuleArmed(rule.domain, rule.id)),
        String(rule.version),
        rule.language,
        String((rule.filters ?? []).length),
        String(countCases(rule.domain)),
        rule.message,
      ]),
    ),
    "Pass `rule` to read one whole, with its query and its filters.",
  ].join("\n\n");
}

function readRules(params: {
  domain?: string;
  rule?: string;
  filter?: string;
  history?: boolean;
}): AgentToolResult<GuardrailsListDetails> {
  const snapshot = guardrailsStore.getSnapshot();
  if (snapshot.error !== "")
    return refused(`the store refuses: ${snapshot.error}`);

  const domains = domainRowsOf(snapshot);
  const base: Omit<
    GuardrailsListDetails,
    "status" | "note" | "rules" | "shown" | "omitted"
  > = {
    store: snapshot.store,
    domain: params.domain ?? "",
    rule: params.rule ?? "",
    query: params.filter ?? "",
    domains,
    revisions: [],
  };

  if (params.rule !== undefined) {
    const rule = guardrailsStore.ruleById(params.rule);
    if (rule === undefined) {
      const near = snapshot.rules
        .filter((entry) => holds(entry, params.rule!))
        .slice(0, MAX_RULE_ROWS);
      return refused(`no rule ${params.rule} is in the store`, {
        rules: ruleRowsOf(near),
        shown: near.length,
        omitted: 0,
        domain: near[0]?.domain ?? "",
      });
    }
    const revisions =
      params.history === true
        ? ruleRevisionsOf(rule.id, MAX_REVISION_ROWS).revisions
        : [];
    return {
      content: [{ type: "text", text: ruleText(rule, revisions) }],
      details: {
        status: "ok",
        ...base,
        rules: ruleRowsOf([rule]),
        revisions: revisionRowsOf(revisions),
        shown: 1,
        omitted: 0,
        note:
          revisions.length === 0 && params.history !== true
            ? "pass `history` for this rule's versions"
            : "",
      },
    };
  }

  const word = params.filter ?? "";
  const rules = snapshot.rules.filter(
    (rule) =>
      (params.domain === undefined || rule.domain === params.domain) &&
      (word === "" || holds(rule, word)),
  );

  if (params.domain !== undefined && rules.length === 0) {
    const known = snapshot.domains.some(
      (domain) => domain.name === params.domain,
    );
    return refused(
      known
        ? `${params.domain} holds no rules${word === "" ? "" : ` that hold "${word}"`}`
        : `no intent named ${params.domain} in the store`,
      { domain: params.domain ?? "" },
    );
  }

  if (params.domain === undefined && word === "") {
    const shown = rules.slice(0, MAX_RULE_ROWS);
    return {
      content: [{ type: "text", text: domainText() }],
      details: {
        status: rules.length === 0 ? "empty" : "ok",
        ...base,
        rules: [],
        shown: 0,
        omitted: 0,
        note: "",
      },
    };
  }

  const shown = rules.slice(0, MAX_RULE_ROWS);
  return {
    content: [
      {
        type: "text",
        text: domainRulesText(params.domain ?? "every intent", shown),
      },
    ],
    details: {
      status: rules.length === 0 ? "empty" : "ok",
      ...base,
      rules: ruleRowsOf(shown),
      shown: shown.length,
      omitted: rules.length - shown.length,
      note: word === "" ? "" : `rules holding "${word}"`,
    },
  };
}

export const guardrailsListTool: PluginTool<
  typeof RulesParametersSchema,
  GuardrailsListDetails
> = {
  name: GUARDRAILS_LIST_TOOL,
  toolsets: [SAFETY_TOOLSET],
  icon: "rule",
  label: "guardrails list",
  description:
    "Lists the guardrail rules, grouped by the policy intent they belong to: the intents and their " +
    "sizes, one intent's rules in the order a block message is chosen, or one rule whole — its query, its " +
    "capture, every filter, the sentence it hands the model, and its versions. Read it before " +
    "writing a rule, so the new one lands beside the rules it competes with instead of inside them. " +
    "It arms nothing and removes nothing: the person's keystroke flips those switches, and " +
    "`guardrails-permit` asks them to stand a rule down.",
  promptSnippet:
    "List the rules by intent, one intent's rules, or one rule whole",
  promptGuidelines: [
    "List the domain before you write into it. A rule that repeats a correction another rule already makes is two answers, and the earlier one is the sentence the agent gets.",
    "Rules arrive in `domain, ordinal` order, and a blocked call carries the earliest match — so the order is the policy, not a listing detail.",
    "A rule with no case naming its id is unproven. The answer says so; `guardrails-fixture-update` writes the cases and `guardrails-test` grades them.",
    "`armed` is read for you and is never changed by this call. `armed no` means the person stood the row down, or a session switch of theirs covers it: the next matching call runs.",
  ],

  executionMode: "sequential",
  parameters: RulesParametersSchema,

  async execute(_toolCallId, params) {
    return readRules(params);
  },
};
