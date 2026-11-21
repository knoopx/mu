import type { TranscriptItem } from "../../src/plugins/core/lib/agent/transcriptState";
import {
  guardrailsStore,
  hitRackOf,
} from "../../src/plugins/guardrails/lib/store";
import { registerGuardrailRules } from "../../src/plugins/guardrails/lib/rules";
import { blockReasonOf } from "../../src/plugins/guardrails/lib/engine";
import {
  domainArmedOf,
  ruleArmedOf,
  Relaxations,
  type MemoryScope,
  spendGranted,
} from "../../src/plugins/guardrails/lib/relax";
import type {
  GuardrailDomain,
  GuardrailEngineState,
  GuardrailHit,
  GuardrailRule,
  GuardrailRuleRevision,
  GuardrailsSnapshot,
  PermitKind,
  StoredGuardrailFixture,
  StoredGuardrailRule,
} from "../../src/plugins/guardrails/types";
import { answer, at, failed, min, ran, userTurn } from "./turn";
const rule = (
  id: string,
  domain: string,
  language: GuardrailRule["language"],
  message: string,
  query = "(command name: (command_name) @name) @command",
): GuardrailRule => ({ id, domain, language, message, query });

export const GUARDRAIL_RULES: GuardrailRule[] = [
  rule(
    "pkg-npm",
    "package-manager",
    "bash",
    "Use Bun equivalents: `bun add`, `bun run`, `bun install`",
  ),
  rule(
    "pkg-global",
    "package-manager",
    "bash",
    "Install packages locally in the project with `bun add <package>`, not globally",
  ),
  rule(
    "pkg-npx",
    "package-manager",
    "bash",
    "Run a project binary through `bunx`, not `npx`",
  ),
  rule(
    "shell-sleep",
    "sleep",
    "bash",
    "Do not `sleep` to wait — run the dependent command directly, or poll the real condition",
  ),
  rule(
    "rm-trash",
    "trash-deletion",
    "bash",
    "Move files to the trash instead of deleting them with `rm`",
  ),
  rule(
    "rm-recursive",
    "trash-deletion",
    "bash",
    "A recursive `rm` is a directory gone — name the files, or use the changes panel",
  ),
  rule(
    "docker-podman",
    "container-runtime",
    "bash",
    "Use Podman instead of Docker",
  ),
  rule(
    "nix-env",
    "nix",
    "bash",
    "Install into the dev shell in flake.nix, not with `nix-env -iA`",
  ),
  rule(
    "nix-flake-update",
    "nix",
    "bash",
    "Update one input: `nix flake update --flake-input`",
  ),
  rule(
    "jj-abandon-unclean",
    "jj",
    "bash",
    "Abandon only after the change is committed elsewhere",
  ),
  rule(
    "py-print",
    "python",
    "python",
    "Log through the module logger, not `print`",
    "(expression_statement (call function: (identifier) @name)) @call",
  ),
  rule(
    "ts-console",
    "typescript",
    "tsx",
    "Log through `logger`, not `console.log`",
    "(call_expression function: (member_expression property: (property_identifier) @name)) @call",
  ),
];

class StubGuardrailsStore {
  private domains: GuardrailDomain[] = [];
  private rules: StoredGuardrailRule[] = [];
  private fixtures: StoredGuardrailFixture[] = [];
  private revisions = new Map<string, GuardrailRuleRevision[]>();
  private hits: GuardrailHit[] = [];
  private engine: GuardrailEngineState = {
    phase: "idle",
    bootMs: 0,
    grammars: [],
  };
  private listeners = new Set<() => void>();
  private snapshot: GuardrailsSnapshot;
  private dirty = true;

  readonly removed: StoredGuardrailRule[] = [];

  constructor() {
    this.snapshot = this.build();
  }

  stubRows(rows: {
    domains: GuardrailDomain[];
    rules: StoredGuardrailRule[];
    revisions: Record<string, GuardrailRuleRevision[]>;
  }): void {
    this.domains = rows.domains.map((domain) => ({ ...domain }));
    this.rules = rows.rules.map((rule) => ({ ...rule }));
    this.fixtures = [];
    this.revisions = new Map(
      Object.entries(rows.revisions).map(([id, history]) => [
        id,
        history.map((revision) => ({ ...revision })),
      ]),
    );
    this.removed.length = 0;
    this.relaxations.clear();
    this.publish();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): GuardrailsSnapshot => {
    if (this.dirty) {
      this.snapshot = this.build();
      this.dirty = false;
    }
    return this.snapshot;
  };

  refresh = (): string => "";

  get sessionId(): string {
    return "stub-session";
  }

  isArmed = (domain: string): boolean =>
    domainArmedOf(
      this.relaxations,
      this.domains.find((entry) => entry.name === domain)?.armed,
      domain,
    );

  isRuleArmed = (domain: string, ruleId: string): boolean => {
    const rule = this.rules.find((entry) => entry.id === ruleId);
    return ruleArmedOf(
      this.relaxations,
      this.isArmed(domain),
      rule?.armed,
      ruleId,
    );
  };

  ruleById = (id: string): StoredGuardrailRule | undefined =>
    this.rules.find((entry) => entry.id === id);

  rulesIn = (domain: string): StoredGuardrailRule[] =>
    this.rules.filter((entry) => entry.domain === domain);

  cases = (): StoredGuardrailFixture[] => [...this.fixtures];

  revisionsOf = (
    ruleId: string,
  ): { error: string; revisions: GuardrailRuleRevision[] } => ({
    error: "",
    revisions: (this.revisions.get(ruleId) ?? []).map((revision) => ({
      ...revision,
    })),
  });

  stubPast = (
    ruleId: string,
    history: readonly GuardrailRuleRevision[],
  ): void => {
    const sorted = [...history]
      .sort((a, b) => b.version - a.version)
      .map((revision) => ({ ...revision }));
    this.revisions.set(ruleId, sorted);
    const rule = this.rules.find((entry) => entry.id === ruleId);
    const newest = sorted[0];
    if (rule !== undefined && newest !== undefined) {
      rule.version = newest.version;
      rule.updatedAt = newest.createdAt;
      rule.writeReason = newest.writeReason;
      if (newest.message !== undefined) rule.message = newest.message;
    }
    this.publish();
  };

  private recordRule = (
    rule: StoredGuardrailRule,
    action: GuardrailRuleRevision["action"],
    reason: string,
    at: number,
  ): void => {
    const history = this.revisions.get(rule.id) ?? [];
    this.revisions.set(rule.id, [
      {
        ruleId: rule.id,
        version: rule.version,
        action,
        writeReason: reason,
        sessionId: "",
        createdAt: at,
        message: rule.message,
      },
      ...history,
    ]);
  };

  record = (hits: readonly GuardrailHit[]): void => {
    if (hits.length === 0) return;
    this.hits = hitRackOf(hits, this.hits);
    this.publish();
  };

  setEngine = (engine: GuardrailEngineState): void => {
    this.engine = engine;
    this.publish();
  };

  toggleDomain = (domain: string): string => {
    const row = this.domains.find((entry) => entry.name === domain);
    if (row === undefined) return `no domain ${domain} is in the store`;
    if (this.relaxations.endSession("domain", domain)) {
      this.publish();
      return `Guardrails armed · ${domain} · the session's stand-down ended`;
    }
    row.armed = !row.armed;
    this.publish();
    return row.armed
      ? `Guardrails armed · ${domain}`
      : `Guardrails disarmed · ${domain}`;
  };

  toggleRule = (ruleId: string): string => {
    const row = this.rules.find((entry) => entry.id === ruleId);
    if (row === undefined) return `no rule ${ruleId} is in the store`;
    if (this.relaxations.endSession("rule", ruleId)) {
      this.publish();
      return `Guardrail armed · ${ruleId} · the session's stand-down ended`;
    }
    row.armed = !row.armed;
    row.version += 1;
    row.updatedAt = Date.now();
    row.writeReason = "flipped in the panel";
    this.recordRule(
      row,
      row.armed ? "arm" : "disarm",
      "flipped in the panel",
      row.updatedAt,
    );
    this.publish();
    return row.armed
      ? `Guardrail armed · ${ruleId}`
      : `Guardrail disarmed · ${ruleId}`;
  };

  removeRuleById = (
    ruleId: string,
  ): { message: string; domainGone: boolean } => {
    const row = this.rules.find((entry) => entry.id === ruleId);
    if (row === undefined)
      return {
        message: `no rule ${ruleId} is in the store`,
        domainGone: false,
      };
    this.removed.push({ ...row, deletedAt: Date.now() });
    row.version += 1;
    row.updatedAt = Date.now();
    this.recordRule(
      row,
      "remove",
      "taken out of the guardrails panel",
      row.updatedAt,
    );
    this.rules = this.rules.filter((entry) => entry.id !== ruleId);
    this.publish();
    const left = this.rulesIn(row.domain).length;
    return {
      message: `Removed ${ruleId} · ${String(left)} ${
        left === 1 ? "rule" : "rules"
      } left in ${row.domain}`,
      domainGone: left === 0,
    };
  };

  clearHits = (): string => {
    this.hits = [];
    this.publish();
    return "Guardrail hits cleared";
  };

  hitFor = (toolCallId: string): GuardrailHit | undefined =>
    this.hits.find((hit) => hit.toolCallId === toolCallId);

  private relaxations = new Relaxations();

  relax = (kind: PermitKind, name: string, scope: MemoryScope): void => {
    this.relaxations.relax(kind, name, scope);
    this.publish();
  };

  granted = (domain: string, ruleId: string): boolean =>
    this.relaxations.granted(domain, ruleId);

  spendPermits = (hits: readonly GuardrailHit[]): void => {
    if (spendGranted(this.relaxations, hits)) this.publish();
  };

  isRelaxed = (kind: PermitKind, name: string): boolean =>
    kind === "domain"
      ? this.relaxations.domainOff(name)
      : this.relaxations.ruleOff(name);

  private build(): GuardrailsSnapshot {
    return {
      store: "the stubbed guardrail store",
      error: "",
      domains: this.domains,
      rules: this.rules,
      refused: 0,
      hits: this.hits,
      engine: this.engine,
      relaxed: this.relaxations.list(),
    };
  }

  private publish(): void {
    this.dirty = true;
    for (const listener of this.listeners) listener();
  }
}

export const guardrailsStub = new StubGuardrailsStore();

export function stubGuardrails(rules: readonly GuardrailRule[]): void {
  const stamp = Date.now();
  const ago = (minutes: number): number => stamp - minutes * 60_000;
  const domains: GuardrailDomain[] = [...new Set(rules.map((r) => r.domain))]
    .sort()
    .map((name) => ({ name, armed: true }));
  const ordinals = new Map<string, number>();
  const stored: StoredGuardrailRule[] = rules.map((entry) => {
    const ordinal = ordinals.get(entry.domain) ?? 0;
    ordinals.set(entry.domain, ordinal + 1);
    return {
      id: entry.id,
      domain: entry.domain,
      language: entry.language,
      query: entry.query,
      message: entry.message,
      ...(entry.capture === undefined ? {} : { capture: entry.capture }),
      ...(entry.filters === undefined ? {} : { filters: entry.filters }),
      ordinal,
      armed: true,
      version: 1,
      writeReason: "handed to the panel by a test",
      createdAt: ago(60),
      updatedAt: stamp,
      deletedAt: null,
    };
  });

  const revisions: Record<string, GuardrailRuleRevision[]> = Object.fromEntries(
    stored.map((entry) => [
      entry.id,
      [
        {
          ruleId: entry.id,
          version: entry.version,
          action: "create" as const,
          writeReason: entry.writeReason,
          sessionId: "",
          createdAt: entry.createdAt,
          message: entry.message,
        },
      ],
    ]),
  );

  guardrailsStub.stubRows({ domains, rules: stored, revisions });
}

export function stubRulePast(
  ruleId: string,
  history: readonly GuardrailRuleRevision[],
): void {
  guardrailsStub.stubPast(ruleId, history);
}

export const ruleRevision = (
  ruleId: string,
  version: number,
  action: GuardrailRuleRevision["action"],
  writeReason: string,
  minutesAgo: number,
  over: Partial<GuardrailRuleRevision> = {},
): GuardrailRuleRevision => ({
  ruleId,
  version,
  action,
  writeReason,

  sessionId: "",
  createdAt: Date.now() - minutesAgo * 60_000,

  message: `use bun, not npm (v${String(version)})`,
  ...over,
});

export const PANEL_RULES: GuardrailRule[] = GUARDRAIL_RULES.filter(
  (entry) => entry.domain >= "package-manager",
);

const hit = (
  toolCallId: string,
  ruleId: string,
  domain: string,
  message: string,
  command: string,
  matchText: string,
  engineMs: number,
  blocked: boolean,
  ms: number,
): GuardrailHit => ({
  ruleId,
  domain,
  message,
  tool: "bash",
  toolCallId,
  language: "bash",
  field: "command",
  text: command,
  start: 0,
  end: matchText.length,
  matchText,
  engineMs,
  blocked,
  at: at(min(ms)),
});

export const GUARDRAIL_HITS: GuardrailHit[] = [
  hit(
    "g-npm-i",
    "pkg-npm",
    "package-manager",
    "Use Bun equivalents: `bun add`, `bun run`, `bun install`",
    "npm i zod",
    "npm",
    0.5,
    true,
    34,
  ),
  hit(
    "g-bun-add-g",
    "pkg-global",
    "package-manager",
    "Install packages locally in the project with `bun add <package>`, not globally",
    "bun add -g eslint",
    "-g",
    0.2,
    true,
    33,
  ),
  hit(
    "g-sleep",
    "shell-sleep",
    "sleep",
    "Do not `sleep` to wait — run the dependent command directly, or poll the real condition",
    "bun run build && sleep 5 && bun test",
    "bun run build && sleep 5 && bun test",
    0.3,
    false,
    31,
  ),
];

export const GUARDRAIL_ROWS: TranscriptItem[] = [
  userTurn("g-user", "Wire up the schema package and typecheck.", 32),
  answer("g-a1", "Installing the schema package, then typechecking."),
  failed(
    "g-npm-i",
    "bash",
    { command: "npm i zod" },
    blockReasonOf(GUARDRAIL_HITS[0]),
    33,
  ),
  answer("g-a2", "Bun it is."),
  failed(
    "g-bun-add-g",
    "bash",
    { command: "bun add -g eslint" },
    blockReasonOf(GUARDRAIL_HITS[1]),
    33.5,
  ),
  answer("g-a3", "Local install, then the typecheck."),
  ran(
    "g-bun-add",
    "bash",
    { command: "bun add zod" },
    "bun add v1.4.4 (38afee6c8)\n\ninstalled zod@4.6.7\n\n1 package installed [220.00ms]",
    34,
  ),
  ran(
    "g-typecheck",
    "bash",
    { command: "bun run typecheck" },
    "$ tsc --noEmit",
    35,
  ),
];

export function guardrailsScene(): TranscriptItem[] {
  registerGuardrailRules(GUARDRAIL_RULES);
  guardrailsStore.setEngine({
    phase: "ready",
    bootMs: 5,
    grammars: ["bash"],
  });
  guardrailsStore.record(GUARDRAIL_HITS);
  return GUARDRAIL_ROWS;
}
