import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import {
  outcomeOf,
  questionOf,
  readAnswer,
  releasePermanently,
  resolveTarget,
  scopeOfWord,
  wordOfScope,
} from "./permit";
import { openGuardrailsDb } from "./db";
import { readGuardrailStore } from "./read";
import type { GuardrailsSnapshot, StoredGuardrailRule } from "../types";

const NOW = 1_700_000_000_000;

const ruleOf = (
  id: string,
  domain: string,
  over: Partial<StoredGuardrailRule> = {},
): StoredGuardrailRule => ({
  id,
  domain,
  language: "bash",
  query: "(command) @root",
  message: `Use \`bun\` instead of \`${id}\``,
  ordinal: 0,
  armed: true,
  version: 3,
  writeReason: "written by the test",
  createdAt: NOW,
  updatedAt: NOW,
  deletedAt: null,
  ...over,
});

const snapshotOf = (
  over: Partial<GuardrailsSnapshot> = {},
): GuardrailsSnapshot => ({
  store: "~/.local/state/mu/guardrails.db",
  error: "",
  domains: [
    { name: "packages", armed: true },
    { name: "processes", armed: true },
  ],
  rules: [
    ruleOf("pkg-npm-i", "packages"),
    ruleOf("pkg-npx", "packages", { ordinal: 1 }),
    ruleOf("sleep-bare", "processes", { domain: "processes", ordinal: 0 }),
  ],
  refused: 0,
  hits: [],
  engine: { phase: "ready", bootMs: 5, grammars: ["bash"] },
  relaxed: [],
  ...over,
});

const scratch = (): string =>
  join(mkdtempSync(join(tmpdir(), "mu-permit-")), "guardrails.db");

describe("what a permit call names", () => {
  test("a rule id names one rule, and carries its own correction to the person", () => {
    const target = resolveTarget(snapshotOf(), "pkg-npm-i");
    expect(target).not.toBeNull();
    expect(target?.kind).toBe("rule");
    expect(target?.domain).toBe("packages");
    expect(target?.message).toBe("Use `bun` instead of `pkg-npm-i`");
    expect(target?.rules).toBe(1);
    expect(target?.armed).toBe(true);
  });

  test("an intent name names the intent, and counts the rules it covers", () => {
    const target = resolveTarget(snapshotOf(), "packages");
    expect(target?.kind).toBe("domain");
    expect(target?.rules).toBe(2);
    expect(target?.message).toBe("2 rules stand in this intent");
  });

  test("a row the person already stood down is not armed, so there is nothing to ask", () => {
    const session = snapshotOf({
      relaxed: [
        { kind: "rule", name: "pkg-npm-i", scope: "session", left: -1 },
      ],
    });
    expect(resolveTarget(session, "pkg-npm-i")?.armed).toBe(false);
    expect(resolveTarget(session, "pkg-npx")?.armed).toBe(true);

    const underIntent = snapshotOf({
      relaxed: [
        { kind: "domain", name: "packages", scope: "session", left: -1 },
      ],
    });
    expect(resolveTarget(underIntent, "pkg-npm-i")?.armed).toBe(false);

    const row = snapshotOf({
      domains: [{ name: "packages", armed: false }],
    });
    expect(resolveTarget(row, "pkg-npm-i")?.armed).toBe(false);

    expect(resolveTarget(snapshotOf(), "nowhere")).toBeNull();
  });

  test("a held one-call permit leaves the row armed, and says the call already gets past", () => {
    const held = snapshotOf({
      relaxed: [{ kind: "rule", name: "pkg-npm-i", scope: "once", left: 1 }],
    });
    expect(resolveTarget(held, "pkg-npm-i")?.armed).toBe(true);
    expect(resolveTarget(held, "pkg-npm-i")?.held).toBe(true);
    expect(resolveTarget(held, "pkg-npx")?.held).toBe(false);

    const underIntent = snapshotOf({
      relaxed: [{ kind: "domain", name: "packages", scope: "once", left: 1 }],
    });
    expect(resolveTarget(underIntent, "pkg-npx")?.held).toBe(true);

    expect(resolveTarget(snapshotOf(), "pkg-npm-i")?.held).toBe(false);
  });
});

describe("the question the composer holds", () => {
  test("it states the guardrail, the rule's correction, and the agent's reason", () => {
    const target = resolveTarget(snapshotOf(), "pkg-npm-i")!;
    const question = questionOf(
      target,
      "The build script has to run npm.",
      null,
    );

    expect(question.question).toBe("Stand the guardrail `pkg-npm-i` down?");
    expect(question.context).toContain("**packages** · `pkg-npm-i`");
    expect(question.context).toContain("Use `bun` instead of `pkg-npm-i`");
    expect(question.context).toContain("> The build script has to run npm.");
    expect(question.context).toContain("Esc refuses");
  });

  test("it offers the three scopes, and says what each one costs", () => {
    const target = resolveTarget(snapshotOf(), "packages")!;
    const question = questionOf(target, "Everything here is npm-only.", null);

    expect(question.options.map((option) => option.label)).toEqual([
      "This time",
      "This session",
      "Permanently",
    ]);
    expect(question.allowMultiple).toBe(false);

    const [once, session, permanently] = question.options;
    expect(once?.description).toContain("the next call that matches");
    expect(session?.description).toContain(
      "stands down until this session ends",
    );
    expect(permanently?.description).toContain("written off in the store");
    for (const option of question.options)
      expect(option.description).toContain("every rule of `packages`");
  });

  test("the scope the agent asked for stands first, and says it was asked for", () => {
    const target = resolveTarget(snapshotOf(), "pkg-npm-i")!;
    const question = questionOf(target, "one run", scopeOfWord("this session"));

    expect(question.options.map((option) => option.label)).toEqual([
      "This session",
      "This time",
      "Permanently",
    ]);
    expect(question.options[0]?.description).toContain(
      "The agent asked for this one.",
    );
    expect(question.options[1]?.description).not.toContain(
      "The agent asked for this one.",
    );
  });
});

describe("the person's answer", () => {
  test("each label is one scope, read back in the person's words", () => {
    expect(readAnswer(["This time"], undefined, false).scope).toBe("once");
    expect(readAnswer(["This session"], undefined, false).scope).toBe(
      "session",
    );
    expect(readAnswer(["Permanently"], undefined, false).scope).toBe(
      "permanently",
    );
    expect(wordOfScope("session")).toBe("this session");
  });

  test("closing the question, or answering in words, stands nothing down", () => {
    const closed = readAnswer([], undefined, true);
    expect(closed.scope).toBeNull();
    expect(closed.cancelled).toBe(true);

    const worded = readAnswer([], "only if you use bunx", false);
    expect(worded.scope).toBeNull();
    expect(worded.words).toBe("only if you use bunx");
  });

  test("the answer says what happens next, in the scope the person chose", () => {
    const rule = resolveTarget(snapshotOf(), "pkg-npm-i")!;
    const once = outcomeOf(rule, readAnswer(["This time"], undefined, false));
    expect(once.status).toBe("ok");
    expect(once.headline).toBe("`pkg-npm-i` released for one call");
    expect(once.note).toContain("Run the blocked call again");

    const session = outcomeOf(
      rule,
      readAnswer(["This session"], undefined, false),
    );
    expect(session.headline).toBe("`pkg-npm-i` stands down for the session");
    expect(session.note).toContain("Nothing was written to the store");

    const refused = outcomeOf(rule, readAnswer([], undefined, true));
    expect(refused.status).toBe("empty");
    expect(refused.note).toContain("Do not ask again for the same call");

    const worded = outcomeOf(
      rule,
      readAnswer([], "never for this repo", false),
    );
    expect(worded.note).toContain("never for this repo");
    expect(worded.note).toContain("Nothing stands down");
  });
});

describe("the permanent choice", () => {
  const seedRows = (path: string): void => {
    const opened = openGuardrailsDb(path);
    if (opened.db === null) throw new Error(opened.error);
    const db = opened.db;
    db.run(
      "INSERT INTO guardrail_domains (name, armed, created_at, updated_at) VALUES ('packages', 1, ?, ?)",
      [NOW, NOW],
    );
    db.run(
      `INSERT INTO guardrail_rules (id, domain, ordinal, language, query, capture, message, filters_json, armed, version, write_reason, created_at, updated_at)
       VALUES ('pkg-npm-i', 'packages', 0, 'bash', '(command) @root', 'root', 'Use bun', '[]', 1, 3, 'seeded', ?, ?)`,
      [NOW, NOW],
    );
  };

  test("a rule's switch goes off, and the reason the person accepted is its revision", () => {
    const path = scratch();
    seedRows(path);
    const snapshot = snapshotOf();
    const target = resolveTarget(snapshot, "pkg-npm-i")!;
    const rule = snapshot.rules.find((entry) => entry.id === "pkg-npm-i")!;

    const wrote = releasePermanently(
      target,
      rule,
      "the release script only runs on npm",
      "sess-1",
      path,
    );
    expect(wrote.error).toBe("");
    expect(wrote.changed).toBe(1);

    const read = readGuardrailStore(path);
    const after = read.rules.find((entry) => entry.id === "pkg-npm-i")!;
    expect(after.armed).toBe(false);
    expect(after.version).toBe(4);

    const reason = after.writeReason;
    expect(reason).toContain("released by the person at the window");
    expect(reason).toContain("the release script only runs on npm");
  });

  test("an intent's switch goes off, and its rules keep their own rows", () => {
    const path = scratch();
    seedRows(path);
    const target = resolveTarget(snapshotOf(), "packages")!;

    const wrote = releasePermanently(
      target,
      null,
      "the whole repo is npm",
      null,
      path,
    );
    expect(wrote.error).toBe("");

    const read = readGuardrailStore(path);
    expect(read.domains.find((entry) => entry.name === "packages")?.armed).toBe(
      false,
    );
    expect(read.rules.every((entry) => entry.armed)).toBe(true);
  });

  test("a store that refuses leaves the guardrail armed and says so", () => {
    const target = resolveTarget(snapshotOf(), "pkg-npm-i")!;
    const rule = snapshotOf().rules[0]!;
    const wrote = releasePermanently(
      target,
      rule,
      "x",
      null,
      join(scratch(), "..", "..", "not-a-directory", "guardrails.db"),
    );
    expect(wrote.changed).toBe(0);
    expect(wrote.error).not.toBe("");
  });
});
