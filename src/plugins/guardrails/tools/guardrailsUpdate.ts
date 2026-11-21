import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { GRAMMAR_ASSETS } from "../../core/lib/languages/grammar";
import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  GUARDRAILS_UPDATE_TOOL,
  MAX_RULES_PER_WRITE,
  RULE_MESSAGE_MAX,
  SAFETY_TOOLSET,
} from "../constants";
import { filterShapeOf } from "../lib/rows";
import { guardrailsStore } from "../lib/store";
import { upsertRules } from "../lib/write";
import type {
  GuardrailFilter,
  GuardrailLanguage,
  GuardrailRule,
  GuardrailsUpdateDetails,
  StoredGuardrailRule,
} from "../types";

const LANGUAGES = Object.keys(GRAMMAR_ASSETS) as GuardrailLanguage[];

const nonEmpty = (description: string) =>
  Type.String({ minLength: 1, pattern: "^\\s*\\S", description });

const FilterSchema = Type.Object({
  regex: nonEmpty(
    "The regular expression, tested against one captured piece of the parsed call.",
  ),
  capture: Type.Optional(
    Type.String({
      description:
        "Which capture to test: a name the query captures, or `$` for the whole text the call carries.",
    }),
  ),
  flags: Type.Optional(
    Type.String({ description: "Regular-expression flags, e.g. `m`." }),
  ),
  not: Type.Optional(
    Type.Boolean({
      description:
        "true — this filter must NOT match, which is how a rule steps around a command that only looks alike.",
    }),
  ),
});

const RuleSchema = Type.Object({
  id: nonEmpty(
    "The rule's id, unique across the store: it is what a block reason prints and what a case's `reason_contains` pins.",
  ),
  domain: nonEmpty(
    "The policy intent the rule belongs to — `packages`, `processes`, `built-in-tools`, `command-habits`, or a language for a rule that reads source. A rule about a shell command never goes in a language domain.",
  ),
  message: Type.Optional(
    Type.String({
      maxLength: RULE_MESSAGE_MAX,
      description:
        "The correction the model reads when the rule stops a call: what to run or write instead, in one or two sentences. Required for a new rule.",
    }),
  ),
  query: Type.Optional(
    Type.String({
      description:
        "The tree-sitter query that finds the shape, e.g. `(command (command_name) @name)`. Required for a new rule.",
    }),
  ),
  capture: Type.Optional(
    Type.String({
      description:
        "Which capture the rule marks, e.g. `name`. Leave it out to mark the query's first capture.",
    }),
  ),
  language: Type.Optional(
    Type.Union(
      LANGUAGES.map((language) => Type.Literal(language)),
      {
        description: `The grammar the query is parsed in. ${LANGUAGES.join(", ")}. Default \`bash\`.`,
      },
    ),
  ),
  filters: Type.Optional(
    Type.Array(FilterSchema, {
      maxItems: 8,
      description:
        "The filter list, which REPLACES the one on the rule. Every filter must pass: one that matches the shape, and usually one `not` filter that steps around the lookalike.",
    }),
  ),
  tools: Type.Optional(
    Type.Array(nonEmpty("A tool this rule applies to, e.g. `bash`"), {
      maxItems: 12,
      description:
        "Restrict the rule to these tools. Leave it out to guard every command and file tool.",
    }),
  ),
  fields: Type.Optional(
    Type.Array(
      nonEmpty("An input field this rule reads, e.g. `command` or `content`"),
      {
        maxItems: 12,
        description:
          "Restrict the rule to these input fields. Leave it out to read `command`/`cmd` for a call and the text fields for a file write.",
      },
    ),
  ),
  ordinal: Type.Optional(
    Type.Integer({
      minimum: 0,
      description:
        "The rule's place in its domain. A blocked call carries the EARLIEST match, so a rule meant to answer before another takes a lower place. Default: the next free place.",
    }),
  ),
  version: Type.Optional(
    Type.Integer({
      minimum: 1,
      description:
        "The version the rule was at when you read it with `guardrails-list`. Required to change a rule; leave it out to create one.",
    }),
  ),
});

const UpdateParametersSchema = Type.Object({
  reason: nonEmpty(
    "Why these rules exist, or why they changed. Every revision of the batch carries it, and it is the only answer a later reader has for why a rule says what it says.",
  ),
  rules: Type.Array(RuleSchema, {
    minItems: 1,
    maxItems: MAX_RULES_PER_WRITE,
    description:
      "The rules this one decision writes — a rule and the rule it steps around are one batch, so the store never holds half of a policy. Each entry names the version it read when it changes a rule that exists.",
  }),
});

type UpdateParams = {
  reason: string;
  rules: RuleParams[];
};

type RuleParams = {
  id: string;
  domain: string;
  message?: string;
  query?: string;
  capture?: string;
  language?: GuardrailLanguage;
  filters?: GuardrailFilter[];
  tools?: string[];
  fields?: string[];
  ordinal?: number;
  version?: number;
};

type RuleLine = GuardrailsUpdateDetails["rules"][number];

function refused(
  lines: readonly string[],
  details: Omit<GuardrailsUpdateDetails, "status" | "note">,
): AgentToolResult<GuardrailsUpdateDetails> {
  const note = lines.join("\n");
  return {
    content: [{ type: "text", text: `guardrails-update: ${note}.` }],
    details: { status: "failed", ...details, note },
  };
}

function mergedRuleOf(
  params: RuleParams,
  existing: StoredGuardrailRule | null,
): GuardrailRule {
  const message = params.message ?? existing?.message ?? "";
  const query = params.query ?? existing?.query ?? "";
  const filters: GuardrailFilter[] | undefined =
    params.filters === undefined
      ? existing?.filters
      : params.filters.map(filterShapeOf);
  return {
    id: params.id,
    domain: params.domain,
    message,
    query,
    language: params.language ?? existing?.language ?? "bash",
    ...(params.capture !== undefined
      ? { capture: params.capture }
      : existing?.capture === undefined
        ? {}
        : { capture: existing.capture }),
    ...(filters === undefined || filters.length === 0 ? {} : { filters }),
    ...(params.tools === undefined
      ? existing?.tools === undefined
        ? {}
        : { tools: existing.tools }
      : { tools: params.tools }),
    ...(params.fields === undefined
      ? existing?.fields === undefined
        ? {}
        : { fields: existing.fields }
      : { fields: params.fields }),
  };
}

const gradingOf = (
  id: string,
  domain: string,
): { cases: number; graded: boolean } => {
  const cases = guardrailsStore
    .cases()
    .filter((entry) => entry.domain === domain);
  return {
    cases: cases.length,
    graded: cases.some((entry) =>
      (entry.expected.reason_contains ?? "").includes(id),
    ),
  };
};

function localRefusalsOf(
  rules: readonly RuleParams[],
): { id: string; reason: string }[] {
  const refused: { id: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const params of rules) {
    if (seen.has(params.id)) {
      refused.push({
        id: params.id,
        reason: "named twice in this call — one entry per rule",
      });
      continue;
    }
    seen.add(params.id);
    if ((guardrailsStore.ruleById(params.id) ?? null) !== null) continue;
    const missing = [
      ...(params.message === undefined || params.message.trim() === ""
        ? ["message"]
        : []),
      ...(params.query === undefined || params.query.trim() === ""
        ? ["query"]
        : []),
    ];
    if (missing.length > 0)
      refused.push({
        id: params.id,
        reason: `a new rule needs ${missing.join(" and ")}`,
      });
  }
  return refused;
}

export function updateRules(
  params: UpdateParams,
): AgentToolResult<GuardrailsUpdateDetails> {
  const snapshot = guardrailsStore.getSnapshot();
  const store = snapshot.store;
  const base: Omit<GuardrailsUpdateDetails, "status" | "note"> = {
    store,
    rules: [],
    written: 0,
    createdDomains: [],
    ungraded: 0,
  };

  if (snapshot.error !== "")
    return refused([`the store refuses: ${snapshot.error}`], base);
  if (params.rules.length === 0)
    return refused(["the call named no rule"], base);

  const early = localRefusalsOf(params.rules);
  if (early.length > 0)
    return refused(
      early.map((entry) => `${entry.id}: ${entry.reason}`),
      {
        ...base,
        rules: early.map((entry) => ({
          id: entry.id,
          domain:
            params.rules.find((rule) => rule.id === entry.id)?.domain ?? "",
          outcome: "",
          version: 0,
          ordinal: -1,
          cases: 0,
          graded: false,
          refusal: entry.reason,
        })),
      },
    );

  const drafts = params.rules.map((params) => {
    const existing = guardrailsStore.ruleById(params.id) ?? null;
    const rule = mergedRuleOf(params, existing);
    return {
      rule,
      ...(params.ordinal === undefined ? {} : { ordinal: params.ordinal }),
      ...(params.version === undefined
        ? {}
        : { expectedVersion: params.version }),
    };
  });

  const wrote = upsertRules(drafts, params.reason, guardrailsStore.sessionId);

  if (wrote.error !== "")
    return refused([wrote.error], {
      ...base,
      rules: wrote.refused.map((entry) => ({
        id: entry.id,
        domain: "",
        outcome: "",
        version: 0,
        ordinal: -1,
        cases: 0,
        graded: false,
        refusal: entry.reason,
      })),
    });
  if (wrote.refused.length > 0)
    return refused(
      wrote.refused.map((entry) => `${entry.id}: ${entry.reason}`),
      {
        ...base,
        rules: wrote.refused.map((entry) => ({
          id: entry.id,
          domain:
            drafts.find((draft) => draft.rule.id === entry.id)?.rule.domain ??
            "",
          outcome: "",
          version: 0,
          ordinal: -1,
          cases: 0,
          graded: false,
          refusal: entry.reason,
        })),
      },
    );

  const reload = guardrailsStore.refresh();
  const created = new Set(wrote.created);

  const lines: RuleLine[] = params.rules.map((params) => {
    const landed = guardrailsStore.ruleById(params.id);
    const grading = gradingOf(params.id, params.domain);
    return {
      id: params.id,
      domain: params.domain,
      outcome: created.has(params.id) ? "created" : "changed",
      version: landed?.version ?? 0,
      ordinal: landed?.ordinal ?? -1,
      cases: grading.cases,
      graded: grading.graded,
      refusal: "",
    };
  });

  const ungraded = lines.filter((line) => !line.graded).length;

  const note = [
    reload === ""
      ? ""
      : `the store refused to reload: ${reload} — the rules are rows, but this session still runs the rules it last read`,
    ungraded === 0
      ? ""
      : `no case pins ${lines
          .filter((line) => !line.graded)
          .map((line) => `\`${line.id}\``)
          .join(
            ", ",
          )} in a case's \`reason_contains\`, so the suite does not prove them yet: write a \`block-*\` and an \`ok-*\` with \`guardrails-fixture-update\`, then run \`guardrails-test\`.`,
    wrote.domains.length === 0
      ? ""
      : `created the intent${wrote.domains.length === 1 ? "" : "s"} ${wrote.domains.join(", ")}, armed like every new domain row — the panel's top level flips it`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  const byDomain = new Map<string, string[]>();
  for (const line of lines) {
    const ids = byDomain.get(line.domain) ?? [];
    ids.push(`\`${line.id}\``);
    byDomain.set(line.domain, ids);
  }
  const landed = [...byDomain.entries()]
    .map(([domain, ids]) => `${ids.join(", ")} in ${domain}`)
    .join("; ");

  const text = [
    `guardrails-update · ${landed}`,
    note,
    ungraded === 0
      ? `run \`guardrails-test\` with domain set to ${[...byDomain.keys()].join(", ")} to see them fire.`
      : "",
  ]
    .filter((block) => block !== "")
    .join("\n\n");

  return {
    content: [{ type: "text", text }],
    details: {
      status: "ok",
      store,
      rules: lines,
      written: wrote.changed,
      createdDomains: wrote.domains,
      ungraded,
      note,
    },
  };
}

export const guardrailsUpdateTool: PluginTool<
  typeof UpdateParametersSchema,
  GuardrailsUpdateDetails
> = {
  name: GUARDRAILS_UPDATE_TOOL,
  toolsets: [SAFETY_TOOLSET],
  icon: "edit-note",
  label: "guardrails update",
  description:
    "Creates or changes guardrail rules — several in one call, under one reason, so a policy " +
    "decision and its exceptions land together. A rule is the shape it looks for in a call (a " +
    "tree-sitter query, the capture it marks, the filters that must pass) and the correction the " +
    "model reads when it stops the call. The whole batch lands or nothing does, and every rule " +
    "written is a revision carrying the reason and the thread that wrote it. Read the domain with " +
    "`guardrails-list` first, and name the version you read to change a rule that exists. It never " +
    "arms, disarms or removes: the person's keystroke flips those switches, and " +
    "`guardrails-permit` asks them to stand one down.",
  promptSnippet:
    "Create or change guardrail rules, several at once, with the reason",
  promptGuidelines: [
    "Ground a rule in what the sessions show, then prove it: one `block-*` case and one `ok-*` case through `guardrails-fixture-update`, and a green `guardrails-test` for that domain. A rule with no case is armed and unproven.",
    "Read the domain first. Two rules that correct the same call are two answers, and only the earlier one's sentence reaches the model.",
    "Batch a rule with the rule it competes with, not with an unrelated one: the answer prints every rule of the call beside the others, and a refusal of one rolls the whole call back.",
    "`message` is the whole advice a blocked call gets: name what to run instead, in the words the model can act on. Do not spend it on the reason the habit is wrong.",
    "One `not` filter is what keeps a rule off the lookalike: the command that mentions the pattern inside a quoted argument, or the read that only looks like a write.",
    "Change, do not stack. When a rule in the domain half covers the case, edit its filters rather than adding a second rule beside it.",
    "`ordinal` is policy: a blocked call carries the earliest match in the domain, so a rule that must answer first takes the lower place.",
  ],

  executionMode: "sequential",
  parameters: UpdateParametersSchema,

  async execute(_toolCallId, params) {
    return updateRules(params as UpdateParams);
  },
};
