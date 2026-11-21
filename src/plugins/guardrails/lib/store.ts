import { existsSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { Listeners } from "../../core/lib/utils/observer";
import { muStateDir } from "../../core/lib/utils/paths";
import { MAX_PANEL_HITS, MAX_REVISION_ROWS } from "../constants";
import type {
  GuardrailDomain,
  GuardrailEngineState,
  GuardrailHit,
  GuardrailRuleRevision,
  GuardrailsSnapshot,
  PermitKind,
  StoredGuardrailFixture,
  StoredGuardrailRule,
} from "../types";
import { guardrailsDbDisplay, guardrailsDbPath } from "./db";
import {
  domainArmedOf,
  ruleArmedOf,
  Relaxations,
  type MemoryScope,
  spendGranted,
} from "./relax";
import { registerGuardrailRules } from "./rules";
import { readGuardrailStore, ruleRevisionsOf } from "./read";
import {
  removeRule as removeRuleRow,
  setDomainArmed,
  setRuleArmed,
} from "./write";

const EMPTY_ENGINE: GuardrailEngineState = {
  phase: "idle",
  bootMs: 0,
  grammars: [],
};

export const hitRackOf = (
  hits: readonly GuardrailHit[],
  standing: readonly GuardrailHit[],
): GuardrailHit[] =>
  hits.length === 0
    ? [...standing]
    : [...hits.slice().reverse(), ...standing].slice(0, MAX_PANEL_HITS);

const REASON_SWITCH = "flipped in the guardrails panel";
const REASON_IMPORT = "switched off before mu kept guardrails in a database";

const LEGACY_STATE_FILE = "guardrails.json";

interface LegacyState {
  armed: boolean;
  disarmed: string[];
  disarmedRules: string[];
}

function readLegacyState(
  env: NodeJS.ProcessEnv = process.env,
): LegacyState | null {
  const path = join(muStateDir(env), LEGACY_STATE_FILE);
  if (!existsSync(path)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
  try {
    renameSync(path, `${path}.imported`);
  } catch {}
  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Record<string, unknown>;
  const names = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((name): name is string => typeof name === "string")
      : [];
  return {
    armed: record["armed"] !== false,
    disarmed: names(record["disarmed"]),
    disarmedRules: names(record["disarmed_rules"]),
  };
}

class GuardrailsStore {
  private domains: GuardrailDomain[] = [];
  private rules: StoredGuardrailRule[] = [];
  private fixtures: StoredGuardrailFixture[] = [];
  private refused = 0;
  private storeError = "";
  private session = "";
  private hits: GuardrailHit[] = [];
  private engine: GuardrailEngineState = EMPTY_ENGINE;
  private relaxations = new Relaxations();
  private listeners = new Listeners();
  private snapshot: GuardrailsSnapshot;
  private dirty = true;

  constructor() {
    this.load();
    this.importLegacyState();
    this.snapshot = this.build();
  }

  subscribe = this.listeners.subscribe;

  noteSession(id: string): void {
    if (
      id !== "" &&
      this.session !== "" &&
      id !== this.session &&
      !this.relaxations.empty
    ) {
      this.relaxations.clear();
      this.publish();
    }
    this.session = id;
  }

  get sessionId(): string {
    return this.session;
  }

  getSnapshot = (): GuardrailsSnapshot => {
    if (this.dirty) {
      this.snapshot = this.build();
      this.dirty = false;
    }
    return this.snapshot;
  };

  private load(): void {
    const read = readGuardrailStore();
    this.storeError = read.error;
    if (read.error !== "") return;
    this.domains = read.domains;
    this.rules = read.rules;
    this.fixtures = read.fixtures;
    this.refused = read.refused;
    registerGuardrailRules(this.rules);
  }

  refresh(): string {
    this.load();
    this.publish();
    return this.storeError;
  }

  private importLegacyState(): void {
    const saved = readLegacyState();
    if (saved === null) return;
    const path = guardrailsDbPath();
    if (!saved.armed)
      for (const domain of this.domains)
        setDomainArmed(domain.name, false, REASON_IMPORT, path);
    for (const name of saved.disarmed)
      setDomainArmed(name, false, REASON_IMPORT, path);
    for (const id of saved.disarmedRules) {
      const rule = this.rules.find((entry) => entry.id === id);
      if (rule !== undefined)
        setRuleArmed(rule, false, REASON_IMPORT, null, path);
    }
    this.load();
  }

  isArmed(domain: string): boolean {
    const row = this.domains.find((entry) => entry.name === domain);
    return domainArmedOf(this.relaxations, row?.armed, domain);
  }

  isRuleArmed(domain: string, ruleId: string): boolean {
    const rule = this.rules.find((entry) => entry.id === ruleId);
    return ruleArmedOf(
      this.relaxations,
      this.isArmed(domain),
      rule?.armed,
      ruleId,
    );
  }

  /** What a person stood down with an answer, rule or domain whole. */
  get relaxed(): GuardrailsSnapshot["relaxed"] {
    return this.relaxations.list();
  }

  /** A person granted a permit that is waiting for a call this rule matches. */
  granted(domain: string, ruleId: string): boolean {
    return this.relaxations.granted(domain, ruleId);
  }

  /** Spends the permits the released call used, once it is known to run. */
  spendPermits(hits: readonly GuardrailHit[]): void {
    if (spendGranted(this.relaxations, hits)) this.publish();
  }

  /** Stands a guardrail down in memory: one call, or the rest of the session. */
  relax(kind: PermitKind, name: string, scope: MemoryScope): void {
    this.relaxations.relax(kind, name, scope);
    this.publish();
  }

  ruleById(id: string): StoredGuardrailRule | undefined {
    return this.rules.find((entry) => entry.id === id);
  }

  rulesIn(domain: string): StoredGuardrailRule[] {
    return this.rules.filter((entry) => entry.domain === domain);
  }

  cases(): StoredGuardrailFixture[] {
    return [...this.fixtures];
  }

  revisionsOf(
    ruleId: string,
    limit: number = MAX_REVISION_ROWS,
  ): { error: string; revisions: GuardrailRuleRevision[] } {
    return ruleRevisionsOf(ruleId, limit);
  }

  record(hits: readonly GuardrailHit[]): void {
    if (hits.length === 0) return;
    this.hits = hitRackOf(hits, this.hits);
    this.publish();
  }

  setEngine(engine: GuardrailEngineState): void {
    if (
      engine.phase === this.engine.phase &&
      engine.bootMs === this.engine.bootMs &&
      engine.error === this.engine.error &&
      engine.grammars.length === this.engine.grammars.length
    )
      return;
    this.engine = engine;
    this.publish();
  }

  toggleDomain(domain: string): string {
    if (this.relaxations.endSession("domain", domain)) {
      this.publish();
      return `Guardrails armed · ${domain} · the session's stand-down ended`;
    }
    const armed = this.isArmed(domain);
    const wrote = setDomainArmed(domain, !armed, REASON_SWITCH);
    if (wrote.error !== "") return `${wrote.error} — nothing changed`;
    this.load();
    this.publish();
    return this.isArmed(domain)
      ? `Guardrails armed · ${domain}`
      : `Guardrails disarmed · ${domain}`;
  }

  toggleRule(ruleId: string): string {
    const rule = this.ruleById(ruleId);
    if (rule === undefined) return `no rule ${ruleId} is in the store`;
    if (this.relaxations.endSession("rule", ruleId)) {
      this.publish();
      return `Guardrail armed · ${ruleId} · the session's stand-down ended`;
    }
    const wrote = setRuleArmed(rule, !rule.armed, REASON_SWITCH);
    if (wrote.error !== "") return `${wrote.error} — nothing changed`;
    this.load();
    this.publish();
    return rule.armed
      ? `Guardrail disarmed · ${ruleId}`
      : `Guardrail armed · ${ruleId}`;
  }

  removeRuleById(ruleId: string): { message: string; domainGone: boolean } {
    const rule = this.ruleById(ruleId);
    if (rule === undefined)
      return {
        message: `no rule ${ruleId} is in the store`,
        domainGone: false,
      };
    const wrote = removeRuleRow(rule, "removed from the guardrails panel");
    if (wrote.error !== "")
      return { message: `${wrote.error} — nothing removed`, domainGone: false };
    const domain = rule.domain;
    this.load();
    this.publish();
    const left = this.rulesIn(domain).length;
    return {
      message: `Removed ${ruleId} from ${guardrailsDbDisplay()} · ${String(left)} ${
        left === 1 ? "rule" : "rules"
      } left in ${domain}`,
      domainGone: left === 0,
    };
  }

  clearHits(): string {
    if (this.hits.length === 0) return "No guardrail hits to clear";
    this.hits = [];
    this.publish();
    return "Guardrail hits cleared";
  }

  hitFor(toolCallId: string): GuardrailHit | undefined {
    return this.hits.find((hit) => hit.toolCallId === toolCallId);
  }

  private build(): GuardrailsSnapshot {
    return {
      store: guardrailsDbDisplay(),
      error: this.storeError,
      domains: this.domains,
      rules: this.rules,
      refused: this.refused,
      hits: this.hits,
      engine: this.engine,
      relaxed: this.relaxations.list(),
    };
  }

  private publish(): void {
    this.dirty = true;
    this.listeners.notify();
  }
}

export const guardrailsStore = new GuardrailsStore();
