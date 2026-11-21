import type { IconName } from "adwaita-gpuix";
import {
  revisionBandOf,
  revisionWindowOf,
  type RevisionBandRow,
} from "../../core/lib/composer/revisions";
import { PANEL_REVISION_ROWS, REVISION_REASON_CHARS } from "../constants";
import type { GuardrailRuleRevision, StoredGuardrailRule } from "../types";

export interface PickedRevision {
  ruleId: string;
  version: number;
}

export interface RuleRevisionRow extends RevisionBandRow {
  message: string;
}

const ACTION_WORDS: Record<GuardrailRuleRevision["action"], string> = {
  import: "imported",
  create: "written",
  update: "changed",
  arm: "armed",
  disarm: "disarmed",
  remove: "removed",
};

const ACTION_ICONS: Record<GuardrailRuleRevision["action"], IconName> = {
  import: "download",
  create: "add",
  update: "edit-note",
  arm: "shield",
  disarm: "shield",
  remove: "delete",
};

export const revisionWordOf = (
  action: GuardrailRuleRevision["action"],
): string => ACTION_WORDS[action];

export const revisionIconOf = (
  action: GuardrailRuleRevision["action"],
): IconName => ACTION_ICONS[action];

export function revisionRowsOf(
  revisions: readonly GuardrailRuleRevision[],
): RuleRevisionRow[] {
  return revisions.map((revision) => ({
    ...revisionBandOf(
      {
        version: revision.version,
        word: revisionWordOf(revision.action),
        icon: revisionIconOf(revision.action),
        reason: revision.writeReason,
        at: revision.createdAt,
      },
      { lineChars: REVISION_REASON_CHARS },
    ),
    message: revision.message ?? "",
  }));
}

export interface RulePaneFacts {
  rule: StoredGuardrailRule | undefined;

  revisions: readonly GuardrailRuleRevision[];

  picked: PickedRevision | null;

  focused: boolean;

  emptyText: string;
}

export interface RulePaneResult {
  ruleId: string;

  domain: string;

  rows: RuleRevisionRow[];

  at: number;

  total: number;

  chosen: number;

  live: number;

  focused: boolean;

  message: string;

  query: string;

  standing: boolean;

  unreadable: boolean;

  emptyText: string;
}

const NO_PANE: Omit<RulePaneResult, "focused" | "emptyText"> = {
  ruleId: "",
  domain: "",
  rows: [],
  at: -1,
  total: 0,
  chosen: 0,
  live: 0,
  message: "",
  query: "",
  standing: false,
  unreadable: false,
};

export function rulePaneFactsOf(facts: RulePaneFacts): RulePaneResult {
  const { rule, revisions, picked, focused, emptyText } = facts;

  if (rule === undefined) return { ...NO_PANE, focused, emptyText };

  const mine = picked !== null && picked.ruleId === rule.id ? picked : null;
  const { listed, at, chosen, entry } = revisionWindowOf(
    revisions,
    mine,
    rule.version,
    PANEL_REVISION_ROWS,
  );

  const message = entry?.message ?? "";

  return {
    ruleId: rule.id,
    domain: rule.domain,
    rows: revisionRowsOf(listed),
    at,
    total: Math.max(revisions.length, rule.version),
    chosen,
    live: rule.version,
    focused,
    message,
    query: rule.query,
    standing: chosen === rule.version,
    unreadable: entry !== undefined && message === "",
    emptyText: "",
  };
}
