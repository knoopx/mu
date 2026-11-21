import { PERMIT_MESSAGE_CHARS, PERMIT_REASON_MAX } from "../constants";
import type { AskQuestion } from "../../interaction/types";
import type {
  GuardrailsCallStatus,
  GuardrailsSnapshot,
  PermitKind,
  PermitScope,
  PermitTarget,
  StoredGuardrailRule,
} from "../types";
import { setDomainArmed, setRuleArmed, type GuardrailWrite } from "./write";

const SCOPES: readonly PermitScope[] = ["once", "session", "permanently"];

const WORDS: Readonly<Record<string, PermitScope>> = {
  "this time": "once",
  "this session": "session",
  permanently: "permanently",
};

export const LABELS: Readonly<Record<PermitScope, string>> = {
  once: "This time",
  session: "This session",
  permanently: "Permanently",
};

export const scopeOfWord = (word: string): PermitScope | null =>
  WORDS[word.trim().toLowerCase()] ?? null;

export const wordOfScope = (scope: PermitScope): string =>
  Object.entries(WORDS).find(([, value]) => value === scope)?.[0] ?? "";

const clipped = (text: string, max: number): string => {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length <= max ? one : `${one.slice(0, max - 1)}…`;
};

const stoodDown = (
  snapshot: GuardrailsSnapshot,
  kind: PermitKind,
  name: string,
): boolean =>
  snapshot.relaxed.some(
    (entry) =>
      entry.scope === "session" && entry.kind === kind && entry.name === name,
  );

/** A permit the person already granted and no call has spent yet. It is not a
 *  switch — the row still reads armed — but the next matching call gets past. */
export function permitHeld(
  snapshot: GuardrailsSnapshot,
  kind: PermitKind,
  name: string,
  domain: string,
): boolean {
  return snapshot.relaxed.some(
    (entry) =>
      entry.scope === "once" &&
      ((entry.kind === kind && entry.name === name) ||
        (entry.kind === "domain" && entry.name === domain)),
  );
}

export const domainArmedOf = (
  snapshot: GuardrailsSnapshot,
  domain: string,
): boolean => {
  const row = snapshot.domains.find((entry) => entry.name === domain);
  return (row?.armed ?? true) && !stoodDown(snapshot, "domain", domain);
};

/** Armed means the next matching call is stopped: the store's row, and the
 *  person's own switches and permits, both say so. */
export function armedOf(
  snapshot: GuardrailsSnapshot,
  rule: StoredGuardrailRule,
): boolean {
  return (
    rule.armed &&
    domainArmedOf(snapshot, rule.domain) &&
    !stoodDown(snapshot, "rule", rule.id)
  );
}

/** What the person named in the call covers: one rule, or a domain whole. */
export function resolveTarget(
  snapshot: GuardrailsSnapshot,
  target: string,
): PermitTarget | null {
  const wanted = target.trim();

  const rule = snapshot.rules.find((entry) => entry.id === wanted);
  if (rule !== undefined)
    return {
      kind: "rule",
      name: rule.id,
      domain: rule.domain,
      message: clipped(rule.message, PERMIT_MESSAGE_CHARS),
      armed: armedOf(snapshot, rule),
      held: permitHeld(snapshot, "rule", rule.id, rule.domain),
      rules: 1,
    };

  const domain = snapshot.domains.find((entry) => entry.name === wanted);
  if (domain === undefined) return null;
  const rules = snapshot.rules.filter((entry) => entry.domain === domain.name);
  return {
    kind: "domain",
    name: domain.name,
    domain: domain.name,
    message: `${String(rules.length)} ${
      rules.length === 1 ? "rule" : "rules"
    } stand in this intent`,
    armed: domainArmedOf(snapshot, domain.name),
    held: permitHeld(snapshot, "domain", domain.name, domain.name),
    rules: rules.length,
  };
}

const coveredBy = (target: PermitTarget): string =>
  target.kind === "rule"
    ? `the rule \`${target.name}\``
    : `every rule of \`${target.name}\``;

const theSubject = (target: PermitTarget): string =>
  target.kind === "rule" ? "the rule" : "the intent";

function scopeOption(
  target: PermitTarget,
  scope: PermitScope,
  asked: PermitScope | null,
): { label: string; description: string } {
  const covered = coveredBy(target);
  const wanted = asked === scope ? " The agent asked for this one." : "";
  if (scope === "once")
    return {
      label: LABELS.once,
      description: `One call goes through: the next call that matches ${covered} is let past, and every call after it is stopped again. Nothing is written to the store.${wanted}`,
    };
  if (scope === "session")
    return {
      label: LABELS.session,
      description: `${covered} stands down until this session ends, and a new session brings it back. Nothing is written to the store; the guardrails panel shows the row unarmed, and Enter there arms it again.${wanted}`,
    };
  return {
    label: LABELS.permanently,
    description: `The switch for ${covered} is written off in the store, the way the panel's Enter writes it, and the agent's reason goes into the rule's history. The panel arms it again.${wanted}`,
  };
}

/** The question the composer holds. The person chooses the scope, not the agent. */
export function questionOf(
  target: PermitTarget,
  reason: string,
  asked: PermitScope | null,
): AskQuestion {
  const order =
    asked === null
      ? [...SCOPES]
      : [asked, ...SCOPES.filter((scope) => scope !== asked)];

  const named =
    target.kind === "rule"
      ? `the guardrail \`${target.name}\``
      : `the \`${target.name}\` guardrails`;

  return {
    id: GUARDRAILS_QUESTION_ID,
    question: `Stand ${named} down?`,
    context: [
      `**${target.domain}** · \`${target.name}\``,
      target.message,
      "",
      "The agent wants to run a call this guardrail stops. Its reason:",
      `> ${clipped(reason, PERMIT_REASON_MAX)}`,
      "",
      "Esc refuses, and the guardrail stays armed. Nothing stands down until you choose.",
    ].join("\n\n"),
    options: order.map((scope) => scopeOption(target, scope, asked)),
    allowMultiple: false,
  };
}

export const GUARDRAILS_QUESTION_ID = "guardrails-permit";

export interface PermitAnswer {
  scope: PermitScope | null;
  words: string;
  cancelled: boolean;
}

/** The person's answer, read as a scope. Anything but a choice leaves the guardrail armed. */
export function readAnswer(
  selected: readonly string[],
  words: string | undefined,
  cancelled: boolean,
): PermitAnswer {
  if (cancelled) return { scope: null, words: "", cancelled: true };
  const chosen = selected[0] ?? "";
  const scope = scopeOfWord(chosen);
  if (scope !== null) return { scope, words: "", cancelled: false };
  return {
    scope: null,
    words: clipped(words ?? chosen, PERMIT_REASON_MAX),
    cancelled: false,
  };
}

/** The store row a permanent release writes, with the reason the person accepted. */
export const auditReasonOf = (reason: string): string =>
  `released by the person at the window: ${clipped(reason, PERMIT_REASON_MAX)}`;

export function releasePermanently(
  target: PermitTarget,
  rule: StoredGuardrailRule | null,
  reason: string,
  sessionId: string | null,
  path: string,
): GuardrailWrite {
  const audit = auditReasonOf(reason);
  if (target.kind === "domain" || rule === null)
    return setDomainArmed(target.name, false, audit, path);
  return setRuleArmed(rule, false, audit, sessionId, path);
}

export interface PermitOutcome {
  status: GuardrailsCallStatus;
  headline: string;
  note: string;
}

/** What the model reads back, in the words of the choice the person made. */
export function outcomeOf(
  target: PermitTarget,
  answer: PermitAnswer,
): PermitOutcome {
  const named = `\`${target.name}\``;
  const subject = theSubject(target);

  if (answer.scope === null) {
    if (answer.cancelled)
      return {
        status: "empty",
        headline: `${named} not released`,
        note: `The person closed the question without choosing, so ${subject} stays armed. Do not ask again for the same call: write what the guardrail stopped and what you would do instead, and let the person answer in the reply.`,
      };
    return {
      status: "empty",
      headline: `${named} not released`,
      note: `The person answered in words instead of choosing a scope: ${JSON.stringify(
        answer.words,
      )}. Nothing stands down. Treat those words as their instruction.`,
    };
  }

  if (answer.scope === "once")
    return {
      status: "ok",
      headline: `${named} released for one call`,
      note: `Run the blocked call again: the next call matching ${coveredBy(
        target,
      )} goes through, then ${subject} guards every call again.`,
    };

  if (answer.scope === "session")
    return {
      status: "ok",
      headline: `${named} stands down for the session`,
      note: "Run the call again. Nothing was written to the store: the guardrails panel shows the row unarmed, and Enter there brings the guardrail back before the session ends.",
    };

  return {
    status: "ok",
    headline: `${named} disarmed in the store`,
    note: "Run the call again. The switch is off in the store, and the rule's history carries the reason the person accepted. Only the panel arms it again.",
  };
}
