import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  GUARDRAILS_FIXTURE_TOOL,
  MAX_FIXTURES_PER_WRITE,
  SAFETY_TOOLSET,
} from "../constants";
import { reportTable } from "../lib/report";
import { guardrailsStore } from "../lib/store";
import { deleteFixtures, upsertFixtures } from "../lib/write";
import type {
  GuardrailFixture,
  GuardrailFixtureOp,
  GuardrailsFixtureUpdateDetails,
} from "../types";

const nonEmptyString = (description: string) =>
  Type.String({ minLength: 1, pattern: "^\\s*\\S", description });

const FixtureEventSchema = Type.Object(
  {
    type: Type.Optional(
      Type.String({
        description: "Event type; `tool_call` is written when omitted",
      }),
    ),
    toolName: Type.Optional(
      Type.String({
        description: "Tool the call is made to — `bash` when omitted",
      }),
    ),
    toolCallId: Type.Optional(
      Type.String({ description: "Optional id for the call under test" }),
    ),
    input: Type.Optional(
      Type.Record(Type.String(), Type.Unknown(), {
        description:
          'Tool input, e.g. `{"command": "npm i zod"}`. A guarded command tool needs `command`',
      }),
    ),
  },
  { additionalProperties: true },
);

const FixtureExpectedSchema = Type.Object(
  {
    block: Type.Boolean({
      description:
        "true — the call must be blocked; false — it must be released",
    }),
    reason_contains: Type.Optional(
      Type.String({
        description:
          "Text the block reason handed to the model must contain (only checked on a block)",
      }),
    ),
    note: Type.Optional(
      Type.String({
        description: "Why the case exists, for the human reading the suite",
      }),
    ),
  },
  { additionalProperties: true },
);

const FixtureSchema = Type.Object(
  {
    id: nonEmptyString(
      "Unique kebab-case id inside the suite: `block-*` for a true positive, `ok-*` for a false positive",
    ),
    event: FixtureEventSchema,
    expected: FixtureExpectedSchema,
    domain: Type.Optional(
      Type.String({
        description:
          "Domain the case belongs to — the suite named by `domain` is used when omitted",
      }),
    ),
  },
  { additionalProperties: true },
);

const FixtureUpdateParametersSchema = Type.Object({
  domain: nonEmptyString(
    "The suite to write, named by its domain, for example `packages`.",
  ),
  fixtures: Type.Optional(
    Type.Array(FixtureSchema, {
      maxItems: MAX_FIXTURES_PER_WRITE,
      description:
        "The records to add or replace. An existing id is replaced in place, and a new id is added.",
    }),
  ),
  delete: Type.Optional(
    Type.Array(nonEmptyString("The id to remove from the suite"), {
      description: 'Ids to delete from the suite (e.g. `["ok-stale-shape"]`)',
    }),
  ),
});

const REASON = "written by guardrails-fixture-update";

const normalize = (
  fixture: GuardrailFixture,
  domain: string,
): GuardrailFixture => ({
  ...fixture,
  domain: fixture.domain ?? domain,
  event: { ...fixture.event, type: fixture.event.type ?? "tool_call" },
});

const op = (
  kind: GuardrailFixtureOp["op"],
  id: string,
  status: GuardrailFixtureOp["status"],
  detail = "",
): GuardrailFixtureOp => ({ op: kind, id, status, detail });

function updateGuardrailFixtures(
  domain: string,
  fixtures: readonly GuardrailFixture[] = [],
  ids: readonly string[] = [],
): AgentToolResult<GuardrailsFixtureUpdateDetails> {
  const snapshot = guardrailsStore.getSnapshot();
  const store = snapshot.store;
  const refused =
    snapshot.error === ""
      ? ""
      : `the store refuses: ${snapshot.error} — nothing was written`;
  const existing = guardrailsStore
    .cases()
    .filter((entry) => entry.domain === domain);
  const known = new Set(existing.map((entry) => entry.id));
  const normalized = fixtures.map((fixture) => normalize(fixture, domain));

  const wrote =
    normalized.length === 0 || refused !== ""
      ? { changed: 0, error: refused }
      : upsertFixtures(normalized, REASON);
  const removed =
    ids.length === 0 || refused !== ""
      ? { changed: 0, error: refused }
      : deleteFixtures(domain, ids, REASON);

  const ops: GuardrailFixtureOp[] = [
    ...normalized.map((fixture) =>
      wrote.error !== ""
        ? op("write", fixture.id, "fail", wrote.error)
        : op(
            "write",
            fixture.id,
            "ok",
            known.has(fixture.id) ? "updated" : "added",
          ),
    ),
    ...ids.map((id) =>
      removed.error !== ""
        ? op("delete", id, "fail", removed.error)
        : known.has(id)
          ? op("delete", id, "ok")
          : op("delete", id, "fail", `no case ${id} in ${domain}`),
    ),
  ];
  const written = ops.filter(
    (entry) => entry.op === "write" && entry.status === "ok",
  ).length;
  const deleted = ops.filter(
    (entry) => entry.op === "delete" && entry.status === "ok",
  ).length;
  const failed = ops.filter((entry) => entry.status === "fail").length;

  if (written + deleted > 0) guardrailsStore.refresh();

  const text = [
    `guardrails-fixture-update · ${domain} · ${
      existing.length === 0
        ? "new suite"
        : `${String(existing.length)} cases before`
    }`,
    reportTable(
      ["op", "id", "status", "detail"],
      ops.map((entry) => [entry.op, entry.id, entry.status, entry.detail]),
    ),
    "",
  ]
    .filter((block) => block !== "")
    .join("\n\n");

  return {
    content: [{ type: "text", text }],
    details: {
      status:
        ops.length === 0 ? "empty" : written + deleted === 0 ? "failed" : "ok",
      store,
      domain,

      note: written + deleted === 0 ? refused : "",
      before: existing.length === 0 ? -1 : existing.length,
      ops,
      written,
      deleted,
      failed,
    },
  };
}

export const guardrailsFixtureUpdateTool: PluginTool<
  typeof FixtureUpdateParametersSchema,
  GuardrailsFixtureUpdateDetails
> = {
  name: GUARDRAILS_FIXTURE_TOOL,
  toolsets: [SAFETY_TOOLSET],
  icon: "ruleSettings",
  label: "guardrails fixture update",
  description:
    "Adds, changes and deletes cases in a guardrails suite. Each record is a tool call and the " +
    "verdict it deserves: an `id`, the `event` under test, and the `expected` verdict, which is " +
    "`block` with an optional `reason_contains` and `note`. Records are upserted by id, and ids " +
    "are deleted, in one pass, and every write is a revision of the case that names this tool. " +
    "Use it when a rule changes and the suite must grow with it, or when a case no longer reflects " +
    "the rule.",
  promptSnippet: "Add, update or delete guardrails cases in a domain's suite",
  promptGuidelines: [
    "Write one `block-*` and one `ok-*` case for every rule you add or change, then run `guardrails-test` for that domain.",
    "Keep ids stable. A suite run and a case's history name the id, so update in place rather than deleting and re-adding.",
    "`reason_contains` pins the wording of the reason. Pin it when the wording is the point of the rule.",
    "A case belongs to the rule it tests, so pass the same `domain` the rule lives in: a case in a domain with no rule guards nothing.",
  ],

  executionMode: "sequential",
  parameters: FixtureUpdateParametersSchema,

  async execute(_toolCallId, params) {
    return updateGuardrailFixtures(
      params.domain,
      params.fixtures ?? [],
      params.delete ?? [],
    );
  },
};
