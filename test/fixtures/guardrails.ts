// The decisions the guardrails panel is drawn against, and the store that
// holds them for a test or a screen. A made-up panel never reads the machine.

import type { TranscriptItem } from "../../src/plugins/core/lib/agent/transcriptState";
import { BLOCK_MARK } from "../../src/plugins/guardrails/lib/externalCommands";
import type { GateEntry } from "../../src/plugins/guardrails/lib/gate";

const decision = (over: Partial<GateEntry> & { key: string }): GateEntry => ({
  pattern: "",
  flags: "",
  reversed: 0,
  action: "block",
  scope: "permanently",
  label: "",
  writeReason: "answered at the window",
  sessionId: "",
  source: "gate",
  ...over,
});

/** A few answers, the way a live store would hold them. */
export const PANEL_DECISIONS: GateEntry[] = [
  decision({
    key: "bun",
    pattern: "bun add -g",
    label: "Install packages locally in the project",
    source: "rule:packages",
    writeReason: "migrated from the guardrail rule pkg-global",
  }),
  decision({
    key: "git",
    pattern: "git push",
    label: "Use jj - the human writes the history",
    source: "rule:version-control",
    writeReason: "migrated from the guardrail rule jj-history-write",
  }),
  decision({
    key: "jj",
    action: "allow",
    label: "the change stack, read and written",
  }),
  decision({
    key: "rg",
    action: "allow",
    scope: "session",
    sessionId: "turn-4",
    label: "search the tree",
  }),
];

/** The name the standing frame imports. */
export const PANEL_RULES: GateEntry[] = PANEL_DECISIONS;
class StubGuardrailsStore {
  private listeners = new Set<() => void>();
  private snapshot: { entries: GateEntry[]; error: string } = {
    entries: [],
    error: "",
  };
  private session = "";

  readonly subscribe = (listen: () => void): (() => void) => {
    this.listeners.add(listen);
    return () => {
      this.listeners.delete(listen);
    };
  };

  readonly getSnapshot = (): { entries: GateEntry[]; error: string } =>
    this.snapshot;

  refresh(): string {
    return this.snapshot.error;
  }

  noteSession(id: string): void {
    this.session = id;
  }

  get sessionId(): string {
    return this.session;
  }

  show(entries: readonly GateEntry[]): void {
    this.snapshot = { entries: [...entries], error: "" };
    for (const listen of this.listeners) listen();
  }
}

export const guardrailsStub = new StubGuardrailsStore();

export function stubGuardrails(
  entries: readonly GateEntry[] = PANEL_DECISIONS,
): void {
  guardrailsStub.show(entries);
}

/** The log rows a screen shows: a caret call the gate refused. */
export function guardrailsScene(): TranscriptItem[] {
  return [
    {
      kind: "tool",
      id: "call-blocked",
      toolCallId: "call-blocked",
      name: "nu",
      args: { snippet: "^bun add -g some-package" },
      status: "error",
      output:
        BLOCK_MARK +
        ": ^bun stands blocked (Install packages locally in the project), so the snippet is refused",
    },
  ];
}
