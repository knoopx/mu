import { getFileIcon, getFileIconColor, type IconName } from "adwaita-gpuix";
import type {
  ComposerPanelRow,
  ComposerRowFigure,
} from "../../core/components/composer/Composer";
import type {
  GuardrailEngineState,
  GuardrailLanguage,
  GuardrailsSnapshot,
  StoredGuardrailRule,
} from "../types";
import { armedOf, domainArmedOf } from "./permit";
import { guardrailsStore } from "./store";
import type { GuardrailsLevel } from "./shortcuts";

export function engineLabel(engine: GuardrailEngineState): string {
  switch (engine.phase) {
    case "idle":
      return "parser idle";
    case "loading":
      return "parser loading…";
    case "ready":
      return `parser ready in ${engine.bootMs}ms · ${
        engine.grammars.length === 0
          ? "no grammar yet"
          : engine.grammars.join(", ")
      }`;
    case "failed":
      return `parser failed: ${engine.error ?? "unknown"}`;
  }
}

function engineFault(engine: GuardrailEngineState): string {
  if (engine.phase === "ready" || engine.phase === "idle") return "";
  return engineLabel(engine);
}

const ruleCountText = (count: number): string =>
  `${String(count)} ${count === 1 ? "rule" : "rules"}`;

const GRAMMAR_FILE: Partial<Record<GuardrailLanguage, string>> = {
  bash: "rule.sh",
  cpp: "rule.cpp",
  csharp: "rule.cs",
  css: "rule.css",
  go: "rule.go",
  java: "rule.java",
  javascript: "rule.js",
  php: "rule.php",
  python: "rule.py",
  ruby: "rule.rb",
  rust: "rule.rs",
  tsx: "rule.tsx",
  typescript: "rule.ts",
};

const GRAMMAR_ICON: Partial<Record<GuardrailLanguage, IconName>> = {
  ini: "settings",
  powershell: "terminal",
  regex: "token",
};

function grammarFigure(language: GuardrailLanguage): ComposerRowFigure {
  const file = GRAMMAR_FILE[language];
  const icon =
    file === undefined
      ? (GRAMMAR_ICON[language] ?? "description")
      : getFileIcon(file);
  const color = file === undefined ? null : getFileIconColor(file);
  return { icon, ...(color === null ? {} : { color }), text: "" };
}

const filtered = <T>(
  rows: readonly T[],
  query: string,
  text: (row: T) => string,
): T[] => {
  const needle = query.trim().toLowerCase();
  return needle === ""
    ? [...rows]
    : rows.filter((row) => text(row).toLowerCase().includes(needle));
};

function domainRows(snapshot: GuardrailsSnapshot): Array<{
  domain: string;
  count: number;
  languages: GuardrailLanguage[];
}> {
  return snapshot.domains.map((entry) => {
    const inDomain = snapshot.rules.filter(
      (rule) => rule.domain === entry.name,
    );
    return {
      domain: entry.name,
      count: inDomain.length,
      languages: [...new Set(inDomain.map((rule) => rule.language))],
    };
  });
}

export const rulesInDomain = (
  snapshot: GuardrailsSnapshot,
  domain: string,
): StoredGuardrailRule[] =>
  snapshot.rules.filter((rule) => rule.domain === domain);

const searchable = (row: {
  domain: string;
  count: number;
  languages: GuardrailLanguage[];
}): string =>
  `${row.domain} ${ruleCountText(row.count)} ${row.languages.join(" ")}`;

const ruleSearchable = (rule: StoredGuardrailRule): string =>
  `${rule.id} ${rule.language} ${rule.message} ${rule.query}`;

export function guardrailDomainRows(
  snapshot: GuardrailsSnapshot,
  query = "",
): ComposerPanelRow[] {
  return filtered(domainRows(snapshot), query, searchable).map((entry) => ({
    kind: "option",
    key: `domain:${entry.domain}`,
    label: entry.domain,
    figures: [
      { text: ruleCountText(entry.count) },
      ...entry.languages.map((language) => grammarFigure(language)),
    ],
    picked: domainArmedOf(snapshot, entry.domain),
    icon: "folder",
  }));
}

export function guardrailRuleRows(
  snapshot: GuardrailsSnapshot,
  domain: string,
  query = "",
): ComposerPanelRow[] {
  return filtered(rulesInDomain(snapshot, domain), query, ruleSearchable).map(
    (rule) => ({
      kind: "option",
      key: `rule:${rule.id}`,
      label: rule.id,

      description: rule.message,
      figures: [grammarFigure(rule.language)],
      picked: armedOf(snapshot, rule),
      icon: "shield",
    }),
  );
}

export function guardrailPanelRows(
  snapshot: GuardrailsSnapshot,
  query = "",
  level: GuardrailsLevel = "domains",
  domain = "",
): ComposerPanelRow[] {
  return level === "rules" && domain !== ""
    ? guardrailRuleRows(snapshot, domain, query)
    : guardrailDomainRows(snapshot, query);
}

export function toggleGuardrail(key: string): string {
  if (key.startsWith("domain:"))
    return guardrailsStore.toggleDomain(key.slice("domain:".length));
  if (key.startsWith("rule:"))
    return guardrailsStore.toggleRule(key.slice("rule:".length));
  return "Nothing to arm here";
}

export function removeGuardrail(key: string): {
  message: string;
  domainGone: boolean;
} {
  if (!key.startsWith("rule:"))
    return {
      message: key.startsWith("domain:")
        ? "A domain is a policy intent — remove its rules one by one"
        : "Nothing to remove here",
      domainGone: false,
    };
  return guardrailsStore.removeRuleById(key.slice("rule:".length));
}

export function guardrailsEmptyText(
  snapshot: GuardrailsSnapshot,
  level: GuardrailsLevel = "domains",
  domain = "",
  query = "",
): string {
  if (snapshot.error !== "") return `The store refuses: ${snapshot.error}`;
  if (level === "rules" && domain !== "")
    return query.trim() === ""
      ? `${domain} holds no rules`
      : `no rule in ${domain} matches ${JSON.stringify(query)}`;
  return snapshot.domains.length === 0
    ? `No domains in ${snapshot.store} — run the guardrails port, or write rules with the tools`
    : "No guardrail domain matches";
}

export function guardrailStatusText(
  snapshot: GuardrailsSnapshot,
  query: string,
  visible: number,
  level: GuardrailsLevel = "domains",
  domain = "",
): string {
  const blocked = snapshot.hits.filter((hit) => hit.blocked).length;
  const sessionOff = snapshot.relaxed.filter(
    (entry) => entry.scope === "session",
  );
  const held = snapshot.relaxed.filter((entry) => entry.scope === "once");
  const rulesLevel = level === "rules" && domain !== "";
  const inDomain = rulesLevel ? rulesInDomain(snapshot, domain) : [];
  const total = rulesLevel ? inDomain.length : snapshot.domains.length;
  const noun = rulesLevel ? "rule" : "domain";
  const cut =
    query.trim() === "" || visible === total
      ? ""
      : `${String(visible)} of ${String(total)} ${
          total === 1 ? noun : `${noun}s`
        } match`;
  const switchLine =
    level === "rules" && domain !== ""
      ? `${domain} · ${String(inDomain.filter((rule) => armedOf(snapshot, rule)).length)} of ${ruleCountText(inDomain.length)} armed`
      : `guardrails · ${String(
          snapshot.domains.filter((entry) =>
            domainArmedOf(snapshot, entry.name),
          ).length,
        )} of ${String(snapshot.domains.length)} ${
          snapshot.domains.length === 1 ? "domain" : "domains"
        } armed`;
  return [
    switchLine,
    cut,
    blocked === 0
      ? ""
      : `${String(blocked)} ${blocked === 1 ? "call" : "calls"} stopped`,

    sessionOff.length === 0
      ? ""
      : `${String(sessionOff.length)} ${
          sessionOff.length === 1 ? "row" : "rows"
        } stood down for the session`,
    held.length === 0
      ? ""
      : `${String(held.length)} one-call ${
          held.length === 1 ? "permit" : "permits"
        } held`,
    snapshot.error !== "" ? snapshot.error : "",
    snapshot.refused === 0
      ? ""
      : `${String(snapshot.refused)} ${
          snapshot.refused === 1 ? "row" : "rows"
        } the store refuses`,
    engineFault(snapshot.engine),
  ]
    .filter((part) => part !== "")
    .join(" · ");
}
