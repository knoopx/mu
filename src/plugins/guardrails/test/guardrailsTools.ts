import { homedir } from "node:os";
import { join } from "node:path";

import {
  GUARDRAILS_COVERAGE_TOOL,
  GUARDRAILS_FIXTURE_TOOL,
  GUARDRAILS_PERMIT_TOOL,
  GUARDRAILS_TEST_TOOL,
} from "../constants";
import type {
  GuardrailsCoverageDetails,
  GuardrailsFixtureUpdateDetails,
  GuardrailsPermitDetails,
  GuardrailsTestDetails,
} from "../types";
import {
  toolCallFixture,
  type ToolFixture,
} from "../../../../test/fixtures/tool";

export const SESSIONS_STORE = join(homedir(), ".pi", "agent", "sessions");

const COVERAGE_ROWS = [
  { domain: "uv", blocks: 91, last: "10m", never: false },
  { domain: "trash-deletion", blocks: 83, last: "28m", never: false },
  { domain: "jj", blocks: 53, last: "54m", never: false },
  { domain: "search-flags", blocks: 31, last: "2h", never: false },
  { domain: "nix", blocks: 16, last: "3d", never: false },
  { domain: "package-manager", blocks: 3, last: "16h", never: false },
  { domain: "container-runtime", blocks: 0, last: "", never: true },
  { domain: "python", blocks: 0, last: "", never: true },
  { domain: "typescript", blocks: 0, last: "", never: true },
];

const COVERAGE_DETAILS: GuardrailsCoverageDetails = {
  status: "ok",
  dir: SESSIONS_STORE,
  error: "",
  files: 1201,
  windowDays: 0,
  ruleCount: 237,
  truncated: false,
  note: "",
  rows: COVERAGE_ROWS,
};

export const GUARDRAILS_COVERAGE_ITEM: ToolFixture = toolCallFixture(
  "call-guardrails-coverage",
  GUARDRAILS_COVERAGE_TOOL,
  { days: 0 },
  "ok",
  [
    `guardrails-coverage · ${SESSIONS_STORE} · every session · 1201 files`,
    "never triggered: container-runtime, python, typescript",
    COVERAGE_ROWS.map((row) => row.domain).join("\n"),
  ].join("\n\n"),
  { details: COVERAGE_DETAILS },
);

const TEST_ROWS: GuardrailsTestDetails["rows"] = [
  {
    domain: "package-manager",
    id: "block-npm-i",
    command: "npm i zod",
    field: "command",
    want: true,
    got: true,
    status: "PASS",
    detail: "",
  },
  {
    domain: "package-manager",
    id: "ok-bun-add",
    command: "bun add zod",
    field: "command",
    want: false,
    got: false,
    status: "PASS",
    detail: "",
  },
  {
    domain: "package-manager",
    id: "block-npm-global",
    command: "bun add -g eslint",
    field: "command",
    want: true,
    got: false,
    status: "FAIL",
    detail: "wanted a block, the engine released it",
  },
  {
    domain: "package-manager",
    id: "ok-bunx",
    command: "bunx prisma generate",
    field: "command",
    want: false,
    got: false,
    status: "PASS",
    detail: "",
  },
  {
    domain: "python",
    id: "block-pip-install",
    command: "pip install requests",
    field: "command",
    want: true,
    got: true,
    status: "PASS",
    detail: "",
  },
  {
    domain: "python",
    id: "ok-python-eval",
    command: "python-eval print(1)",
    field: "command",
    want: false,
    got: false,
    status: "PASS",
    detail: "",
  },
];

const TEST_DETAILS: GuardrailsTestDetails = {
  status: "ok",
  store: "~/.local/state/mu/guardrails.db",
  domain: null,
  fixture: null,
  suites: ["package-manager", "python"],
  engine: { phase: "ready", bootMs: 6, grammars: ["bash", "python"] },
  note: "disarmed in this run: python — the suite proves the rule, not the arming",
  pass: 5,
  fail: 1,
  total: 6,
  rows: TEST_ROWS,
};

export const GUARDRAILS_TEST_ITEM: ToolFixture = toolCallFixture(
  "call-guardrails-test",
  GUARDRAILS_TEST_TOOL,
  {},
  "ok",
  [
    "guardrails-test · suites package-manager, python · parser ready in 6ms",
    "domain  fixture  field  want  got  status  detail",
    "pass=5 fail=1 total=6",
  ].join("\n\n"),
  { details: TEST_DETAILS },
);

const FIXTURE_WRITE_DETAILS: GuardrailsFixtureUpdateDetails = {
  status: "ok",
  store: "~/.local/state/mu/guardrails.db",
  domain: "package-manager",
  note: "",
  before: 3,
  ops: [
    { op: "write", id: "block-npm-i", status: "ok", detail: "updated" },
    { op: "write", id: "block-npm-run", status: "ok", detail: "added" },
    { op: "delete", id: "ok-stale-shape", status: "ok", detail: "" },
  ],
  written: 2,
  deleted: 1,
  failed: 0,
};

const PERMIT_BASE: GuardrailsPermitDetails = {
  status: "ok",
  store: "~/.local/state/mu/guardrails.db",
  target: "pkg-npm",
  kind: "rule",
  domain: "package-manager",
  message: "Use Bun equivalents: `bun add`, `bun run`, `bun install`",
  scope: "this session",
  asked: "this session",
  rules: 1,
  written: 0,
  words: "",
  note: "Run the call again. Nothing was written to the store: the guardrails panel shows the row unarmed, and Enter there brings the guardrail back before the session ends.",
};

export const GUARDRAILS_PERMIT_ITEM: ToolFixture = toolCallFixture(
  "call-guardrails-permit",
  GUARDRAILS_PERMIT_TOOL,
  {
    target: "pkg-npm",
    reason: "the release script only runs under npm",
    scope: "this session",
  },
  "ok",
  ["guardrails-permit · pkg-npm · this session", PERMIT_BASE.note].join("\n\n"),
  { details: PERMIT_BASE },
);

export const GUARDRAILS_PERMIT_REFUSED_ITEM: ToolFixture = toolCallFixture(
  "call-guardrails-permit-refused",
  GUARDRAILS_PERMIT_TOOL,
  { target: "rm-trash", reason: "the trash folder is not on this machine" },
  "ok",
  [
    "guardrails-permit · rm-trash",
    "The person closed the question without choosing, so the rule stays armed. Do not ask again for the same call: write what the guardrail stopped and what you would do instead, and let the person answer in the reply.",
  ].join("\n\n"),
  {
    details: {
      ...PERMIT_BASE,
      target: "rm-trash",
      domain: "trash-deletion",
      message: "Move files to the trash instead of deleting them with `rm`",
      status: "empty",
      scope: "",
      asked: "",
      note: "The person closed the question without choosing, so the rule stays armed. Do not ask again for the same call: write what the guardrail stopped and what you would do instead, and let the person answer in the reply.",
    },
  },
);

export const GUARDRAILS_FIXTURE_ITEM: ToolFixture = toolCallFixture(
  "call-guardrails-fixture-write",
  GUARDRAILS_FIXTURE_TOOL,
  { domain: "package-manager" },
  "ok",
  [
    "guardrails-fixture-update · package-manager · 3 fixtures before",
    "op  id  status  detail",
    "written=2 deleted=1 failed=0 file=package-manager.fixtures.json",
  ].join("\n\n"),
  { details: FIXTURE_WRITE_DETAILS },
);
