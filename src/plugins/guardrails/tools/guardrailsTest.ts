import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import {
  GUARDRAILS_TEST_TOOL,
  MAX_TEST_FIXTURES,
  SAFETY_TOOLSET,
} from "../constants";
import { runFixture } from "../lib/fixtures";
import { warmGuardrails } from "../lib/engine";
import { reloadGuardrails } from "../lib/guardrailsExtension";
import { suitesOf } from "../lib/read";
import { reportTable, yesNo } from "../lib/report";
import { engineLabel } from "../lib/panelRows";
import { guardrailsStore } from "../lib/store";
import type {
  GuardrailEngineState,
  GuardrailFixtureSuite,
  GuardrailsTestDetails,
} from "../types";

const TestParametersSchema = Type.Object({
  domain: Type.Optional(
    Type.String({
      minLength: 1,
      pattern: "^\\s*\\S",
      description:
        "The suite to run, named by its domain, for example `packages`. Leave it out to run every suite.",
    }),
  ),
  fixture: Type.Optional(
    Type.String({
      minLength: 1,
      pattern: "^\\s*\\S",
      description:
        "A case id to run on its own, for example `block-npm-i`. It needs `domain`.",
    }),
  ),
});

const engineNow = (): GuardrailEngineState =>
  guardrailsStore.getSnapshot().engine;

const storeName = (): string => guardrailsStore.getSnapshot().store;

function suitesNow(): GuardrailFixtureSuite[] {
  const snapshot = guardrailsStore.getSnapshot();
  return [...suitesOf(guardrailsStore.cases()).entries()].map(
    ([domain, fixtures]) => ({
      domain,
      store: snapshot.store,
      fixtures,
      ...(snapshot.error === "" ? {} : { error: snapshot.error }),
    }),
  );
}

const suiteNote = (suites: readonly GuardrailFixtureSuite[]): string => {
  const broken = suites.filter((suite) => suite.error !== undefined);
  if (broken.length === 0) return "";
  return `suites with trouble:\n${broken
    .map((suite) => `  ${suite.domain}: ${suite.error}`)
    .join("\n")}`;
};

const disarmedNote = (suites: readonly GuardrailFixtureSuite[]): string => {
  const off = guardrailsStore
    .getSnapshot()
    .domains.filter(
      (domain) =>
        !domain.armed && suites.some((suite) => suite.domain === domain.name),
    )
    .map((domain) => domain.name);
  if (off.length === 0) return "";
  return `disarmed in this run: ${off.join(", ")} — the suite proves the rule, not the arming; the app would release these hits`;
};

type TestRow = GuardrailsTestDetails["rows"][number];

function emptyDetails(input: {
  store: string;
  domain: string | null;
  fixture: string | null;
  suites: readonly string[];
  note: string;
}): GuardrailsTestDetails {
  return {
    status: "failed",
    store: input.store,
    domain: input.domain,
    fixture: input.fixture,
    suites: [...input.suites],
    engine: engineNow(),
    note: input.note,
    pass: 0,
    fail: 0,
    total: 0,
    rows: [],
  };
}

function rejected(
  text: string,
  details: GuardrailsTestDetails,
): AgentToolResult<GuardrailsTestDetails> {
  return { content: [{ type: "text", text }], details };
}

function suitesHere(
  all: readonly GuardrailFixtureSuite[],
  domain?: string,
): readonly GuardrailFixtureSuite[] {
  if (domain === undefined) return all;
  return all.filter((suite) => suite.domain === domain);
}

const domainNames = (suites: readonly GuardrailFixtureSuite[]): string[] =>
  suites.map((suite) => suite.domain);

function noSuiteResult(
  store: string,
  domain: string,
  fixture: string | undefined,
  all: readonly GuardrailFixtureSuite[],
): AgentToolResult<GuardrailsTestDetails> {
  const here = domainNames(all);
  const note = `no suite named ${domain} in ${store}`;
  return rejected(
    `guardrails-test: ${note}\nsuites here: ${here.length === 0 ? "none" : here.join(", ")}`,
    emptyDetails({
      store,
      domain,
      fixture: fixture ?? null,
      suites: here,
      note,
    }),
  );
}

function needsDomainResult(
  store: string,
  fixture: string,
  all: readonly GuardrailFixtureSuite[],
): AgentToolResult<GuardrailsTestDetails> {
  const note =
    "`fixture` needs `domain` — a case's key is its domain plus its id, and ids repeat across domains";
  return rejected(
    `guardrails-test: ${note}.`,
    emptyDetails({
      store,
      domain: null,
      fixture,
      suites: domainNames(all),
      note,
    }),
  );
}

interface FixtureRun {
  rows: TestRow[];
  pass: number;
  fail: number;
  ran: number;
}

async function runSuites(
  suites: readonly GuardrailFixtureSuite[],
  fixture?: string,
): Promise<FixtureRun> {
  const rows: TestRow[] = [];
  let pass = 0;
  let fail = 0;
  let ran = 0;
  for (const suite of suites) {
    for (const caseOf of suite.fixtures) {
      if (fixture !== undefined && caseOf.id !== fixture) continue;
      if (ran >= MAX_TEST_FIXTURES) break;
      ran += 1;
      const outcome = await runFixture(caseOf);
      if (outcome.status === "PASS") pass += 1;
      else fail += 1;
      rows.push({
        domain: suite.domain,
        id: outcome.id,
        command: outcome.command,
        field: outcome.field,
        want: outcome.want,
        got: outcome.got,
        status: outcome.status,
        detail: outcome.detail,
      });
    }
  }
  return { rows, pass, fail, ran };
}

function rulesNote(): string {
  const error = reloadGuardrails();
  return error === ""
    ? ""
    : `the store refuses: ${error} — this run graded the rules the app last read`;
}

function runNote(
  run: FixtureRun,
  suites: readonly GuardrailFixtureSuite[],
  domain: string | undefined,
  fixture: string | undefined,
  rules: string,
): string {
  const total = run.pass + run.fail;
  const missing =
    fixture !== undefined && total === 0
      ? `no case named ${fixture} in ${domain ?? "any suite"}`
      : "";
  const empty =
    total === 0 && missing === ""
      ? suites.length === 0
        ? `no suite in ${storeName()} — a domain's cases are rows of guardrail_fixtures`
        : "the suites hold no cases — every rule needs a block-* case and an ok-* case"
      : "";
  return [rules, missing, empty, suiteNote(suites), disarmedNote(suites)]
    .filter((line) => line !== "")
    .join("\n");
}

function runReport(
  suites: readonly string[],
  engine: string,
  note: string,
  run: FixtureRun,
): string {
  const total = run.pass + run.fail;
  const tally: (readonly [string, string | number])[] = [
    ["pass", run.pass],
    ["fail", run.fail],
    ["total", total],
  ];
  if (run.ran >= MAX_TEST_FIXTURES) tally.push(["capped", MAX_TEST_FIXTURES]);
  return [
    `guardrails-test · suites ${suites.join(", ") !== "" ? suites.join(", ") : "none"} · ${engine}`,
    note,
    reportTable(
      ["domain", "fixture", "field", "want", "got", "status", "detail"],
      run.rows.map((row) => [
        row.domain,
        row.id,
        row.field,
        yesNo(row.want),
        yesNo(row.got),
        row.status,
        row.detail,
      ]),
    ),
    "",
  ]
    .filter((block) => block !== "")
    .join("\n\n");
}

async function runGuardrailTests(
  domain?: string,
  fixture?: string,
): Promise<AgentToolResult<GuardrailsTestDetails>> {
  const store = storeName();
  const snapshot = guardrailsStore.getSnapshot();
  if (snapshot.error !== "") {
    const note = `the store refuses: ${snapshot.error}`;
    return rejected(
      `guardrails-test: ${note}.`,
      emptyDetails({
        store,
        domain: domain ?? null,
        fixture: fixture ?? null,
        suites: [],
        note,
      }),
    );
  }

  const all = suitesNow();
  const wanted = suitesHere(all, domain);
  if (domain !== undefined && wanted.length === 0)
    return noSuiteResult(store, domain, fixture, all);
  if (fixture !== undefined && domain === undefined)
    return needsDomainResult(store, fixture, all);

  const rules = rulesNote();
  await warmGuardrails();
  const run = await runSuites(wanted, fixture);
  const note = runNote(run, wanted, domain, fixture, rules);
  const suites = domainNames(wanted);

  return {
    content: [
      {
        type: "text",
        text: runReport(suites, engineLabel(engineNow()), note, run),
      },
    ],
    details: {
      status: run.pass + run.fail === 0 ? "empty" : "ok",
      store,
      domain: domain ?? null,
      fixture: fixture ?? null,
      suites,
      engine: engineNow(),
      note,
      pass: run.pass,
      fail: run.fail,
      total: run.pass + run.fail,
      rows: run.rows,
    },
  };
}

export const guardrailsTestTool: PluginTool<
  typeof TestParametersSchema,
  GuardrailsTestDetails
> = {
  name: GUARDRAILS_TEST_TOOL,
  toolsets: [SAFETY_TOOLSET],
  icon: "rule",
  label: "guardrails test",
  description:
    "Runs the guardrails suites and reports PASS or FAIL for each case, with a pass, fail and " +
    "total summary. A case is one tool call and the verdict it deserves: a `block-*` case must be " +
    "stopped, an `ok-*` case must be released, and `reason_contains` must appear in the reason " +
    "written to the model. The `field` column says what was read: `command` for a shell call, and " +
    "`newText`, `content` or `oldText` for a file call. The rules and cases are read from the " +
    "store again before the run, so a rule armed, added or removed since the app booted is graded " +
    "as it stands. Run it after changing a rule.",
  promptSnippet:
    "Run the guardrails suites and report PASS or FAIL for each case",
  promptGuidelines: [
    "Run `guardrails-test` after changing a rule. A suite that passes is the proof a rule is safe to keep.",
    "The run reads the store again first, so it grades the rules as they stand, and a store that refuses to answer is named in the note instead of a run that graded stale rules.",
    "Every rule needs one `block-*` case and one `ok-*` case. The first shows the rule fires, and the second shows it does not fire on a command that only looks alike.",
    "Pass `domain` to run one suite, and `domain` with `fixture` to run one case. A case's key is its domain plus its id.",
    "A file case is a `write` or `edit` call. Its `path` chooses the language the text is read in, so a `.py` case is checked against python rules.",
    "A suite grades the rule, and not whether the domain is armed. A disarmed domain still passes its `block-*` case, and the run names those domains.",
  ],

  executionMode: "sequential",
  parameters: TestParametersSchema,

  async execute(_toolCallId, params) {
    return runGuardrailTests(params.domain, params.fixture);
  },
};
