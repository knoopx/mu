// The panel reads one snapshot: the program decisions the store holds.
//
// No domains, no rules, no revisions. A row is the person's answer about a
// program outside mu, and guardrails keep nothing else.

import { gateEntries, gateStoreError, type GateEntry } from "./gate";

export interface GuardrailsSnapshot {
  /** Every decision, as the table holds it. */
  entries: GateEntry[];
  /** Why the table cannot be read, or nothing. */
  error: string;
}

class GuardrailsStore {
  private changed = new Set<() => void>();
  private snapshot: GuardrailsSnapshot = { entries: [], error: "" };
  private session = "";

  /** The session this process stands in: a `this session` row names it. */
  get sessionId(): string {
    return this.session;
  }

  noteSession(id: string): void {
    this.session = id;
  }

  readonly subscribe = (listen: () => void): (() => void) => {
    this.changed.add(listen);
    return () => {
      this.changed.delete(listen);
    };
  };

  readonly getSnapshot = (): GuardrailsSnapshot => this.snapshot;

  /** Reads the table again and tells whoever is watching. */
  refresh(): string {
    this.snapshot = { entries: gateEntries(), error: gateStoreError() };
    for (const listen of this.changed) listen();
    return this.snapshot.error;
  }
}

export const guardrailsStore = new GuardrailsStore();
