import type { GuardrailRelaxation, PermitKind, PermitScope } from "../types";

/** The two scopes that hold no row: one call, and the rest of the session. */
export type MemoryScope = Extract<PermitScope, "once" | "session">;

export const domainKey = (name: string): string => `domain:${name}`;

export const ruleKey = (id: string): string => `rule:${id}`;

const keyOf = (kind: PermitKind, name: string): string =>
  kind === "domain" ? domainKey(name) : ruleKey(name);

const SCOPE_ONCE = "once";

/** The store's armed rows say what the person left switched on. These are the
 *  releases a person granted by an answer, and they hold no row: a session
 *  switch dies with the session, and a one-time permit is spent by one call. */
export class Relaxations {
  private sessions = new Set<string>();
  private permits = new Map<string, number>();

  /** The rule the call would hit, and the domain it stands in. */
  private heldBy(domain: string, ruleId: string): string[] {
    return [ruleKey(ruleId), domainKey(domain)];
  }

  relax(kind: PermitKind, name: string, scope: MemoryScope): void {
    const key = keyOf(kind, name);
    if (scope === SCOPE_ONCE) {
      this.permits.set(key, (this.permits.get(key) ?? 0) + 1);
      return;
    }
    this.sessions.add(key);
  }

  /** True when a person switched this off for the session, rule or domain whole. */
  offFor(domain: string, ruleId: string): boolean {
    return this.heldBy(domain, ruleId).some((key) => this.sessions.has(key));
  }

  domainOff(name: string): boolean {
    return this.sessions.has(domainKey(name));
  }

  ruleOff(id: string): boolean {
    return this.sessions.has(ruleKey(id));
  }

  /** True when a one-time permit is waiting for a call this rule matches. */
  granted(domain: string, ruleId: string): boolean {
    return this.heldBy(domain, ruleId).some(
      (key) => (this.permits.get(key) ?? 0) > 0,
    );
  }

  /** Spends the permit the released call used. */
  spend(domain: string, ruleId: string): void {
    for (const key of this.heldBy(domain, ruleId)) {
      const left = this.permits.get(key) ?? 0;
      if (left <= 0) continue;
      if (left === 1) this.permits.delete(key);
      else this.permits.set(key, left - 1);
      return;
    }
  }

  /** The panel's switch puts the guardrail back and ends the session's answer.
   *  A one-time permit is not a switch, so the row's Enter leaves it to spend itself. */
  endSession(kind: PermitKind, name: string): boolean {
    return this.sessions.delete(keyOf(kind, name));
  }

  holds(kind: PermitKind, name: string): boolean {
    const key = keyOf(kind, name);
    return this.sessions.has(key) || (this.permits.get(key) ?? 0) > 0;
  }

  list(): GuardrailRelaxation[] {
    const rows: GuardrailRelaxation[] = [];
    for (const key of this.sessions)
      rows.push({
        kind: key.startsWith("domain:") ? "domain" : "rule",
        name: key.slice(key.indexOf(":") + 1),
        scope: "session",
        left: -1,
      });
    for (const [key, left] of this.permits)
      rows.push({
        kind: key.startsWith("domain:") ? "domain" : "rule",
        name: key.slice(key.indexOf(":") + 1),
        scope: "once",
        left,
      });
    return rows;
  }

  get empty(): boolean {
    return this.sessions.size === 0 && this.permits.size === 0;
  }

  clear(): void {
    this.sessions.clear();
    this.permits.clear();
  }
}

// The rows the store keeps say what the person left switched on, and a
// Relaxations record says what a person stood down by answering. Whether a call
// is stopped is the answer to both at once, so the store and the test double it
// stands in for read the one rule here.

/** A domain stands while its own row is armed and no session switched it off. */
export const domainArmedOf = (
  relaxations: Relaxations,
  rowArmed: boolean | undefined,
  domain: string,
): boolean => (rowArmed ?? true) && !relaxations.domainOff(domain);

/** A rule stands while its domain does, its own row is armed, and no session
 *  switched the rule off. A domain whole off covers the rule too. */
export const ruleArmedOf = (
  relaxations: Relaxations,
  domainArmed: boolean,
  rowArmed: boolean | undefined,
  ruleId: string,
): boolean => domainArmed && (rowArmed ?? true) && !relaxations.ruleOff(ruleId);

/** A released call ran: spend the one-time permits its hits were held by, and
 *  say whether any went, so the caller publishes once for the whole batch. */
export const spendGranted = (
  relaxations: Relaxations,
  hits: readonly { domain: string; ruleId: string }[],
): boolean => {
  let spent = false;
  for (const hit of hits) {
    if (!relaxations.granted(hit.domain, hit.ruleId)) continue;
    relaxations.spend(hit.domain, hit.ruleId);
    spent = true;
  }
  return spent;
};
