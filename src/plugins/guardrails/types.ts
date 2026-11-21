import type { Shortcut } from "adwaita-gpuix/shortcuts";
import type { ComposerPanelRow } from "../core/components/composer/Composer";
import type { SourceLanguage } from "../core/lib/languages/languages";
import type { LanguageRuntimeState } from "../core/lib/languages/runtime";
import type { BandCursor } from "../core/lib/composer/panelCursor";
import type { GuardrailRulePaneProps } from "./components/GuardrailRulePane";
import type { GuardrailsHalf, GuardrailsLevel } from "./lib/shortcuts";

export type GuardrailLanguage = SourceLanguage;

export interface GuardrailRule {
  id: string;

  domain: string;

  message: string;
  language: GuardrailLanguage;

  query: string;

  capture?: string;

  tools?: readonly string[];

  fields?: readonly string[];

  filters?: GuardrailFilter[];
}

export interface StoredGuardrailRule extends GuardrailRule {
  ordinal: number;
  armed: boolean;
  version: number;
  writeReason: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface StoredGuardrailFixture extends GuardrailFixture {
  ordinal: number;
  version: number;
  writeReason: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface GuardrailDomain {
  name: string;
  armed: boolean;
}

export interface GuardrailRuleRevision {
  ruleId: string;
  version: number;
  action: "import" | "create" | "update" | "arm" | "disarm" | "remove";
  writeReason: string;
  sessionId: string;
  createdAt: number;

  message?: string;
}

export interface GuardrailFilter {
  capture?: string;
  regex: string;
  flags?: string;

  not?: boolean;
}

export type PermitKind = "rule" | "domain";

export type PermitScope = "once" | "session" | "permanently";

/** A release a person granted with an answer: it holds no store row, and it
 *  says how much longer the guardrail stands down. `left` is -1 for a session
 *  switch, which lasts the session, and a call count for a one-time permit. */
export interface GuardrailRelaxation {
  kind: PermitKind;
  name: string;
  scope: "once" | "session";
  left: number;
}

/** What one `guardrails-permit` call names: a rule, or a domain whole. */
export interface PermitTarget {
  kind: PermitKind;
  name: string;
  domain: string;
  message: string;
  armed: boolean;
  /** A permit the person already granted and no call has spent yet. */
  held: boolean;
  rules: number;
}

export interface GuardrailHit {
  ruleId: string;
  domain: string;
  message: string;
  tool: string;
  toolCallId: string;

  language: GuardrailLanguage;

  field: string;

  text: string;

  start: number;
  end: number;

  matchText: string;

  engineMs: number;

  blocked: boolean;
  at: number;

  /** Set when a person's one-time permit let a matching call through. */
  released?: "once";
}

export type GuardrailEngineState = LanguageRuntimeState;

export type GuardrailSkipReason =
  | "off"
  | "unguarded-tool"
  | "empty"
  | "no-rules"
  | "no-grammar"
  | "no-match"
  | "timeout"
  | "engine-failed";

export interface GuardrailEvaluation {
  primary: GuardrailHit | null;

  hits: GuardrailHit[];
  skip: GuardrailSkipReason | null;
  engineMs: number;
  language: GuardrailLanguage | null;

  sources: number;
}

export interface GuardrailsSnapshot {
  store: string;

  error: string;
  domains: readonly GuardrailDomain[];

  rules: readonly StoredGuardrailRule[];

  refused: number;
  hits: readonly GuardrailHit[];
  engine: GuardrailEngineState;

  /** Releases a person granted by answering, holding no store row. */
  relaxed: readonly GuardrailRelaxation[];
}

export interface GuardrailFixtureExpected {
  block: boolean;

  reason_contains?: string;

  note?: string;
}

export interface GuardrailFixtureEvent {
  type?: string;
  toolName?: string;
  toolCallId?: string;
  input?: Record<string, unknown>;
}

export interface GuardrailFixture {
  id: string;

  domain?: string;
  context?: Record<string, unknown>;
  event: GuardrailFixtureEvent;
  expected: GuardrailFixtureExpected;
}

export interface GuardrailFixtureSuite {
  domain: string;

  store: string;
  fixtures: GuardrailFixture[];

  error?: string;
}

export interface GuardrailFixtureOp {
  op: "write" | "delete";
  id: string;
  status: "ok" | "fail";
  detail: string;
}

export interface GuardrailCoverageRow {
  domain: string;

  blocks: number;

  last: string;
  never: boolean;
}

export type GuardrailsCallStatus = "ok" | "empty" | "failed";

export interface GuardrailsTestDetails {
  status: GuardrailsCallStatus;

  store: string;
  domain: string | null;
  fixture: string | null;
  suites: string[];
  engine: GuardrailEngineState;

  note: string;
  pass: number;
  fail: number;
  total: number;
  rows: {
    domain: string;
    id: string;
    command: string;
    field: string;
    want: boolean;
    got: boolean;
    status: "PASS" | "FAIL";
    detail: string;
  }[];
}

export interface GuardrailsFixtureUpdateDetails {
  status: GuardrailsCallStatus;

  store: string;
  domain: string;

  note: string;

  before: number;
  ops: { op: string; id: string; status: "ok" | "fail"; detail: string }[];
  written: number;
  deleted: number;
  failed: number;
}

export interface GuardrailsListDetails {
  status: GuardrailsCallStatus;

  store: string;

  domain: string;
  rule: string;
  query: string;

  domains: { name: string; armed: boolean; rules: number; cases: number }[];

  rules: {
    id: string;
    domain: string;
    armed: boolean;
    version: number;
    ordinal: number;
    language: string;
    message: string;

    capture: string;
    query: string;
    filters: number;

    cases: number;
    graded: boolean;
  }[];

  revisions: {
    version: number;
    action: string;
    writeReason: string;
    at: string;
    message: string;
  }[];

  shown: number;
  omitted: number;

  note: string;
}

export interface GuardrailsUpdateDetails {
  status: GuardrailsCallStatus;

  store: string;

  rules: {
    id: string;
    domain: string;

    outcome: string;
    version: number;

    ordinal: number;

    cases: number;
    graded: boolean;

    refusal: string;
  }[];

  written: number;

  createdDomains: string[];

  ungraded: number;

  note: string;
}

export interface GuardrailsPermitDetails {
  status: GuardrailsCallStatus;

  store: string;

  target: string;
  kind: PermitKind;
  domain: string;
  message: string;

  /** The scope the person chose, in their words, or "" when they refused. */
  scope: string;
  asked: string;

  rules: number;
  written: number;

  /** The person's own words, when they typed instead of choosing. */
  words: string;

  note: string;
}

export interface GuardrailsCoverageDetails {
  status: GuardrailsCallStatus;
  dir: string;

  error: string;
  files: number;
  windowDays: number;
  ruleCount: number;
  truncated: boolean;
  note: string;
  rows: GuardrailCoverageRow[];
}

export interface GuardrailsPanelApi {
  snapshot: GuardrailsSnapshot;
  level: GuardrailsLevel;

  domain: string;
  rows: readonly ComposerPanelRow[];

  band: number | undefined;

  total: number;
  statusText: string;
  emptyText: string;

  half: GuardrailsHalf;

  keys: readonly Shortcut[];

  cursorOf(key: string): BandCursor;

  panePropsOf(key: string): GuardrailRulePaneProps;

  placeholder: string;

  openDomain(key: string): boolean;

  back(): void;

  toggle(key: string): string;

  remove(key: string): string;

  runKey(id: string): boolean;
}
