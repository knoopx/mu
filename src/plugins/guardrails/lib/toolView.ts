import type { BadgeVariant } from "adwaita-gpuix";

import { firstLine } from "../../../utils/truncate";
import {
  detailFlag,
  detailList,
  detailNumber,
  detailStrings,
  detailText,
  detailWord,
} from "../../core/lib/agent/toolDetails";
import { counted, homeLabel, partsLine } from "../../core/lib/agent/toolText";
import {
  sectionOf,
  type ToolPaintRow,
  type ToolPaintSection,
  type ToolRowCell,
} from "../../core/lib/ui/toolRowPaint";
import {
  GUARDRAILS_COVERAGE_TOOL,
  GUARDRAILS_FIXTURE_TOOL,
  GUARDRAILS_LIST_TOOL,
  GUARDRAILS_UPDATE_TOOL,
  GUARDRAILS_PERMIT_TOOL,
  GUARDRAILS_TEST_TOOL,
  MAX_COVERAGE_ROWS,
  MAX_FIXTURE_ROWS,
  MAX_RULE_ROWS,
  MAX_TEST_ROWS,
} from "../constants";
import type {
  GuardrailCoverageRow,
  GuardrailEngineState,
  GuardrailFixtureOp,
  GuardrailsCallStatus,
  GuardrailsCoverageDetails,
  GuardrailsFixtureUpdateDetails,
  GuardrailsPermitDetails,
  GuardrailsUpdateDetails,
  GuardrailsListDetails,
  GuardrailsTestDetails,
} from "../types";

type TestRow = GuardrailsTestDetails["rows"][number];

const STATUSES = [
  "ok",
  "empty",
  "failed",
] as const satisfies readonly GuardrailsCallStatus[];

export interface GuardrailsToolView {
  tool: string;
  status: GuardrailsCallStatus;

  scope: string;

  headline: string;

  cells: readonly ToolRowCell[];

  sections: readonly ToolPaintSection[];

  omitted: number;

  note: string;
}

export const GUARDRAILS_BADGE_VARIANTS: Readonly<Record<string, BadgeVariant>> =
  {
    pass: "success",
    fail: "destructive",
    never: "warning",

    ungraded: "warning",
    failed: "destructive",

    released: "success",
    refused: "warning",
  };

const viewOf = (
  tool: string,
  status: GuardrailsCallStatus,
): GuardrailsToolView => ({
  tool,
  status,
  scope: "",
  headline: "",
  cells: [],
  sections: [],
  omitted: 0,
  note: "",
});

const cellsOf = (
  ...pairs: readonly (readonly [string, string | number])[]
): ToolRowCell[] =>
  pairs
    .map(([label, value]) => ({ label, value: String(value).trim() }))
    .filter((cell) => cell.value !== "" && cell.value !== "0");

const statusOf = (
  details: { status?: unknown },
  itemStatus: string,
): GuardrailsCallStatus =>
  itemStatus === "error"
    ? "failed"
    : (detailWord(details.status, STATUSES) ?? "ok");

const cap = <T>(
  rows: readonly T[],
  limit: number,
): { shown: T[]; omitted: number } => ({
  shown: rows.slice(0, limit),
  omitted: Math.max(0, rows.length - limit),
});

function testRow(row: TestRow): ToolPaintRow {
  const passed = detailText(row.status).toUpperCase() === "PASS";
  return {
    key: `${row.domain}/${row.id}`,
    primary: row.id,
    secondary: `${row.field}: ${firstLine(row.command)}`,

    trailing: detailFlag(row.got, false) ? "blocked" : "released",
    badge: passed ? "pass" : "fail",
    tone: passed ? "neutral" : "bad",
    members: row.detail === "" ? undefined : [firstLine(row.detail)],
  };
}

function suiteSections(rows: readonly ToolPaintRow[]): ToolPaintSection[] {
  const groups: { title: string; rows: ToolPaintRow[] }[] = [];
  const index = new Map<string, ToolPaintRow[]>();
  for (const row of rows) {
    const domain = row.key.slice(0, row.key.indexOf("/"));
    const held = index.get(domain);
    if (held === undefined) {
      const opened = [row];
      index.set(domain, opened);
      groups.push({ title: domain, rows: opened });
    } else held.push(row);
  }
  return groups.length <= 1 ? sectionOf("", rows) : groups;
}

function testView(
  details: GuardrailsTestDetails,
  itemStatus: string,
): GuardrailsToolView {
  const status = statusOf(details, itemStatus);
  const v = viewOf(GUARDRAILS_TEST_TOOL, status);
  const suites = detailStrings(details.suites);
  const asked = detailText(details.domain).trim();
  const rows = detailList<TestRow>(details.rows);
  const capped = cap(rows, MAX_TEST_ROWS);
  const pass = detailNumber(details.pass);
  const fail = detailNumber(details.fail);
  const total = detailNumber(details.total);
  const engine = details.engine as GuardrailEngineState | undefined;

  v.scope =
    suites.length === 1
      ? suites[0]!
      : asked === ""
        ? counted(suites.length, "suite")
        : asked;
  v.headline =
    total === 0
      ? ""
      : partsLine(
          `${String(pass)}/${String(total)} pass`,
          fail === 0 ? "" : `${String(fail)} fail`,
        );
  v.cells = cellsOf(
    ["engine", detailText(engine?.phase)],
    ["grammars", detailList<unknown>(engine?.grammars).length],
  );
  v.sections = suiteSections(capped.shown.map(testRow));
  v.omitted = capped.omitted;
  v.note = firstLine(details.note);
  return v;
}

function fixtureOpRow(op: GuardrailFixtureOp): ToolPaintRow {
  const failed = detailText(op.status).trim().toLowerCase() === "fail";
  const written = detailText(op.op).trim().toLowerCase() === "write";
  return {
    key: `${op.op}/${op.id}`,
    primary: op.id,
    secondary: failed ? firstLine(op.detail) : "",
    trailing: written
      ? detailText(op.detail).trim() === "updated"
        ? "updated"
        : "added"
      : "deleted",
    badge: failed ? "failed" : "",
    tone: failed ? "bad" : "neutral",
  };
}

function fixtureView(
  details: GuardrailsFixtureUpdateDetails,
  itemStatus: string,
): GuardrailsToolView {
  const status = statusOf(details, itemStatus);
  const v = viewOf(GUARDRAILS_FIXTURE_TOOL, status);
  const ops = detailList<GuardrailFixtureOp>(details.ops);
  const capped = cap(ops, MAX_FIXTURE_ROWS);
  const before = detailNumber(details.before);

  v.scope = detailText(details.domain).trim();
  v.headline = partsLine(
    counted(detailNumber(details.written), "write"),
    counted(detailNumber(details.deleted), "deletion"),
    detailNumber(details.failed) === 0
      ? ""
      : `${String(detailNumber(details.failed))} failed`,
  );

  v.cells = cellsOf([
    "fixtures",
    before < 0 ? "new" : `${String(before)} before`,
  ]);
  v.sections = sectionOf("", capped.shown.map(fixtureOpRow));
  v.omitted = capped.omitted;
  v.note = firstLine(details.note);
  return v;
}

function ruleRow(rule: GuardrailsListDetails["rules"][number]): ToolPaintRow {
  const graded = detailFlag(rule.graded, false);
  return {
    key: `${rule.domain}/${rule.id}`,
    primary: rule.id,
    secondary: firstLine(rule.message),
    trailing: partsLine(
      rule.armed ? "armed" : "disarmed",
      `v${String(rule.version)}`,
      `place ${String(rule.ordinal)}`,
      `${String(rule.filters)} filters`,
    ),
    badge: graded ? "" : "ungraded",
    tone: rule.armed ? "neutral" : "warn",
  };
}

function rulesView(
  details: GuardrailsListDetails,
  itemStatus: string,
): GuardrailsToolView {
  const status = statusOf(details, itemStatus);
  const v = viewOf(GUARDRAILS_LIST_TOOL, status);
  const rules = detailList<GuardrailsListDetails["rules"][number]>(
    details.rules,
  );
  const domains = detailList<GuardrailsListDetails["domains"][number]>(
    details.domains,
  );
  const revisions = detailList<GuardrailsListDetails["revisions"][number]>(
    details.revisions,
  );
  const capped = cap(rules, MAX_RULE_ROWS);

  const askedRule = detailText(details.rule).trim();
  const askedDomain = detailText(details.domain).trim();
  v.scope =
    askedRule !== ""
      ? askedRule
      : askedDomain !== ""
        ? askedDomain
        : "the rule set";
  v.headline =
    rules.length === 0 && domains.length === 0
      ? ""
      : rules.length === 0
        ? counted(domains.length, "intent")
        : partsLine(
            counted(rules.length, "rule"),
            domains.length === 0 || askedRule !== ""
              ? ""
              : counted(domains.length, "intent"),
          );
  v.cells = cellsOf(
    ["versions", revisions.length],
    [
      "cases",
      rules.reduce((total, rule) => total + detailNumber(rule.cases), 0),
    ],
  );
  v.sections = sectionOf("", capped.shown.map(ruleRow));
  v.omitted = detailNumber(details.omitted);
  v.note = firstLine(details.note);
  return v;
}

function writtenRuleRow(
  rule: GuardrailsUpdateDetails["rules"][number],
): ToolPaintRow {
  const graded = detailFlag(rule.graded, false);
  const refusal = detailText(rule.refusal).trim();
  const ordinal = detailNumber(rule.ordinal);
  const created = detailWord(rule.outcome, ["created", "changed"]);
  return {
    key: `rule/${rule.id}`,
    primary: detailText(rule.id).trim(),
    secondary: partsLine(
      detailText(rule.domain).trim(),
      refusal === "" ? (created ?? "") : firstLine(refusal),
    ),
    primaryMuted: refusal !== "",
    trailing: partsLine(
      ordinal < 0 ? "" : `place ${String(ordinal)}`,
      `v${String(detailNumber(rule.version))}`,
      counted(detailNumber(rule.cases), "case"),
    ),
    badge: refusal !== "" ? "refused" : graded ? "" : "ungraded",
    tone: refusal !== "" ? "bad" : graded ? "ok" : "warn",
  };
}

function updateView(
  details: GuardrailsUpdateDetails,
  itemStatus: string,
): GuardrailsToolView {
  const status = statusOf(details, itemStatus);
  const v = viewOf(GUARDRAILS_UPDATE_TOOL, status);
  const rules = detailList<GuardrailsUpdateDetails["rules"][number]>(
    details.rules,
  );
  const capped = cap(rules, MAX_RULE_ROWS);
  const intents = [
    ...new Set(
      rules
        .map((rule) => detailText(rule.domain).trim())
        .filter((domain) => domain !== ""),
    ),
  ];
  const ungraded = detailNumber(details.ungraded);

  v.scope = partsLine(...intents);
  v.headline = partsLine(
    counted(detailNumber(details.written), "rule"),
    ungraded === 0 ? "" : `${String(ungraded)} ungraded`,
    detailNumber(details.written) === 0 && status !== "ok"
      ? "nothing landed"
      : "",
  );
  v.cells = cellsOf([
    "new intent",
    detailStrings(details.createdDomains).join(", "),
  ]);
  v.sections = sectionOf("", capped.shown.map(writtenRuleRow));
  v.omitted = capped.omitted;
  v.note = firstLine(details.note);
  return v;
}

function permitRow(details: GuardrailsPermitDetails): ToolPaintRow {
  const scope = detailText(details.scope).trim();
  const released = scope !== "";
  return {
    key: `permit/${detailText(details.target).trim()}`,
    primary: detailText(details.target).trim(),
    secondary: firstLine(details.message),
    primaryMuted: !released,
    trailing: partsLine(
      released ? scope : "still armed",
      detailNumber(details.rules) === 1
        ? ""
        : counted(detailNumber(details.rules), "rule"),
      detailNumber(details.written) === 0 ? "" : "switch written",
    ),
    badge: released ? "released" : "refused",
    tone: released ? "ok" : "warn",
  };
}

function permitView(
  details: GuardrailsPermitDetails,
  itemStatus: string,
): GuardrailsToolView {
  const status = statusOf(details, itemStatus);
  const v = viewOf(GUARDRAILS_PERMIT_TOOL, status);
  const scope = detailText(details.scope).trim();
  const asked = detailText(details.asked).trim();

  v.scope = detailText(details.domain).trim();
  v.headline = scope === "" ? "no release" : `released · ${scope}`;
  v.cells = cellsOf(
    ["asked for", asked],
    ["switch", detailNumber(details.written) === 0 ? "" : "written"],
  );
  v.sections = sectionOf("", [permitRow(details)]);
  v.note = firstLine(details.note);
  return v;
}

function coverageRow(row: GuardrailCoverageRow, worst: number): ToolPaintRow {
  const never = detailFlag(row.never, false);
  const blocks = detailNumber(row.blocks);
  return {
    key: row.domain,
    primary: row.domain,
    secondary: "",

    primaryMuted: never,
    trailing: partsLine(
      counted(blocks, "block"),
      row.last === "" ? "" : `${row.last} ago`,
    ),
    badge: never ? "never" : "",
    tone: never ? "warn" : "ok",
    meter: worst === 0 ? null : { score: blocks, worst },
  };
}

function coverageView(
  details: GuardrailsCoverageDetails,
  itemStatus: string,
): GuardrailsToolView {
  const status = statusOf(details, itemStatus);
  const v = viewOf(GUARDRAILS_COVERAGE_TOOL, status);
  const rows = detailList<GuardrailCoverageRow>(details.rows);
  const capped = cap(rows, MAX_COVERAGE_ROWS);
  const never = rows.filter((row) => detailFlag(row.never, false)).length;
  const worst = rows.reduce(
    (top, row) => Math.max(top, detailNumber(row.blocks)),
    0,
  );
  const days = detailNumber(details.windowDays);

  v.scope = homeLabel(detailText(details.dir).trim());
  v.headline = partsLine(
    counted(rows.length, "domain"),
    never === 0 ? "" : `${String(never)} never fired`,
    days === 0 ? "every session" : `last ${String(days)}d`,
  );
  v.cells = cellsOf(
    ["files", detailNumber(details.files)],
    ["rules", detailNumber(details.ruleCount)],
  );
  v.sections = sectionOf(
    "",
    capped.shown.map((row) => coverageRow(row, worst)),
  );
  v.omitted = capped.omitted;
  v.note =
    status === "failed"
      ? firstLine(detailText(details.error))
      : status === "empty"
        ? "no rules — nothing has had a chance to fire"
        : firstLine(details.note);
  return v;
}

type Fold = (details: unknown, itemStatus: string) => GuardrailsToolView;

const FOLD_OF_TOOL: ReadonlyMap<string, Fold> = new Map([
  [
    GUARDRAILS_TEST_TOOL,
    (details, status) => testView(details as GuardrailsTestDetails, status),
  ],
  [
    GUARDRAILS_FIXTURE_TOOL,
    (details, status) =>
      fixtureView(details as GuardrailsFixtureUpdateDetails, status),
  ],
  [
    GUARDRAILS_COVERAGE_TOOL,
    (details, status) =>
      coverageView(details as GuardrailsCoverageDetails, status),
  ],
  [
    GUARDRAILS_LIST_TOOL,
    (details, status) => rulesView(details as GuardrailsListDetails, status),
  ],
  [
    GUARDRAILS_UPDATE_TOOL,
    (details, status) => updateView(details as GuardrailsUpdateDetails, status),
  ],
  [
    GUARDRAILS_PERMIT_TOOL,
    (details, status) => permitView(details as GuardrailsPermitDetails, status),
  ],
]);

export function guardrailsToolViewOf(
  name: string,
  details: unknown,
  itemStatus: string,
): GuardrailsToolView | null {
  const fold = FOLD_OF_TOOL.get(name.toLowerCase());
  if (fold === undefined) return null;
  if (details === null || typeof details !== "object") return null;
  return fold(details, itemStatus);
}

export const guardrailsScopeOf = (view: GuardrailsToolView): string =>
  view.scope;

export function guardrailsTailOf(view: GuardrailsToolView): string[] {
  if (view.status === "failed") return [view.note];
  return [view.headline];
}

export const guardrailsNoteOf = (view: GuardrailsToolView): string =>
  view.status === "failed" ? "" : view.note;
