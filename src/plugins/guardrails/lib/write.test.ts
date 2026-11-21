import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

import { warmGuardrails } from "./engine";
import { blockReasonOf, evaluateToolCall } from "./engine";
import { readGuardrailStore, ruleRevisionsOf } from "./read";
import { registerGuardrailRules } from "./rules";
import { removeRule, upsertRules, type GuardrailRuleDraft } from "./write";
import type { GuardrailRule } from "../types";

const scratch = (): string =>
  join(mkdtempSync(join(tmpdir(), "mu-guardrails-")), "guardrails.db");

const ruleOf = (over: Partial<GuardrailRule> = {}): GuardrailRule => ({
  id: "test-run-filter",
  domain: "command-habits",
  message: "Run the suite and read its whole answer.",
  language: "bash",
  query: "(program) @root",
  capture: "root",
  filters: [{ regex: "^bun[ \\t]+test", capture: "$" }],
  ...over,
});

const draftOf = (
  over: Partial<GuardrailRule> = {},
  meta: { ordinal?: number; expectedVersion?: number } = {},
): GuardrailRuleDraft => ({
  rule: ruleOf(over),
  ...(meta.ordinal === undefined ? {} : { ordinal: meta.ordinal }),
  ...(meta.expectedVersion === undefined
    ? {}
    : { expectedVersion: meta.expectedVersion }),
});

const rowsOf = (path: string) => {
  const read = readGuardrailStore(path);
  expect(read.error, read.error).toBe("");
  return read;
};

describe("writing a rule", () => {
  test("a new rule lands as one row, armed by the schema's default", () => {
    const path = scratch();
    const wrote = upsertRules(
      [draftOf()],
      "the suite proved the shape",
      "sess-1",
      path,
    );

    expect(wrote.error).toBe("");
    expect(wrote.refused).toEqual([]);
    expect(wrote.created).toEqual(["test-run-filter"]);
    expect(wrote.updated).toEqual([]);

    expect(wrote.domains).toEqual(["command-habits"]);

    const rows = rowsOf(path);
    expect(rows.domains.map((domain) => [domain.name, domain.armed])).toEqual([
      ["command-habits", true],
    ]);
    const rule = rows.rules[0]!;
    expect(rule.domain).toBe("command-habits");
    expect(rule.version).toBe(1);
    expect(rule.armed).toBe(true);
    expect(rule.ordinal).toBe(0);
    expect(rule.writeReason).toBe("the suite proved the shape");
    expect(rule.filters).toHaveLength(1);
  });

  test("the write leaves a revision that names the reason and the thread", () => {
    const path = scratch();
    upsertRules([draftOf()], "grounded in 991 re-runs", "sess-42", path);

    const history = ruleRevisionsOf("test-run-filter", 20, path);
    expect(history.error).toBe("");
    expect(history.revisions).toHaveLength(1);
    const first = history.revisions[0]!;
    expect(first.version).toBe(1);
    expect(first.action).toBe("create");
    expect(first.writeReason).toBe("grounded in 991 re-runs");
    expect(first.sessionId).toBe("sess-42");
    expect(first.message).toBe("Run the suite and read its whole answer.");
  });

  test("a change has to name the version it read, or nothing is written", () => {
    const path = scratch();
    upsertRules([draftOf()], "first", "sess-1", path);

    const blind = upsertRules(
      [draftOf({ message: "a different sentence" })],
      "edited blind",
      "sess-1",
      path,
    );
    expect(blind.changed).toBe(0);
    expect(blind.refused[0]?.reason).toContain("version 1");

    const stale = upsertRules(
      [draftOf({ message: "a different sentence" }, { expectedVersion: 7 })],
      "edited from a stale read",
      "sess-1",
      path,
    );
    expect(stale.changed).toBe(0);
    expect(stale.refused[0]?.reason).toContain("re-read");

    const rule = rowsOf(path).rules[0]!;
    expect(rule.message).toBe("Run the suite and read its whole answer.");
    expect(rule.version).toBe(1);
  });

  test("a change keeps the halves the call left out and bumps the version", () => {
    const path = scratch();
    upsertRules([draftOf()], "first", "sess-1", path);

    const wrote = upsertRules(
      [
        draftOf(
          {
            message:
              "Run the suite whole, then read the failure under the name.",
          },
          { expectedVersion: 1 },
        ),
      ],
      "the message was too short to act on",
      "sess-2",
      path,
    );
    expect(wrote.updated).toEqual(["test-run-filter"]);

    const rule = rowsOf(path).rules[0]!;
    expect(rule.version).toBe(2);
    expect(rule.message).toContain("the failure under the name");

    expect(rule.query).toBe("(program) @root");
    expect(rule.capture).toBe("root");
    expect(rule.filters).toHaveLength(1);

    const history = ruleRevisionsOf("test-run-filter", 20, path);
    expect(
      history.revisions.map((revision) => [revision.version, revision.action]),
    ).toEqual([
      [2, "update"],
      [1, "create"],
    ]);
  });

  test("a capture the query never marks is refused, because it would block nothing", () => {
    const path = scratch();
    const wrote = upsertRules(
      [draftOf({ query: "(program) @root", capture: "name" })],
      "a guess",
      "sess-1",
      path,
    );
    expect(wrote.changed).toBe(0);
    expect(wrote.refused[0]?.reason).toContain("never captures");
    expect(rowsOf(path).rules).toEqual([]);
  });

  test("a rule the host would refuse at registration never reaches a row", () => {
    const path = scratch();
    const wrote = upsertRules(
      [
        draftOf({ id: "no-message", message: "  " }),
        draftOf({ id: "bad-filter", filters: [{ regex: "(unclosed" }] }),
        draftOf({
          id: "no-grammar",
          language: "cobol" as GuardrailRule["language"],
        }),
      ],
      "three guesses",
      "sess-1",
      path,
    );
    expect(wrote.changed).toBe(0);
    expect(wrote.refused.map((entry) => entry.id)).toEqual([
      "no-message",
      "bad-filter",
      "no-grammar",
    ]);

    expect(rowsOf(path).rules).toEqual([]);
  });

  test("one bad draft stops the whole batch, and names the bad one", () => {
    const path = scratch();
    const wrote = upsertRules(
      [draftOf({ id: "fine-rule" }), draftOf({ id: "fine-rule-2", query: "" })],
      "two at once",
      "sess-1",
      path,
    );
    expect(wrote.changed).toBe(0);
    expect(wrote.refused).toHaveLength(1);
    expect(wrote.refused[0]?.id).toBe("fine-rule-2");
    expect(rowsOf(path).rules).toEqual([]);
  });

  test("an id is one rule, wherever it was written", () => {
    const path = scratch();
    upsertRules([draftOf()], "first", "sess-1", path);
    const wrote = upsertRules(
      [draftOf({ domain: "packages" })],
      "moved house",
      "sess-1",
      path,
    );
    expect(wrote.changed).toBe(0);
    expect(wrote.refused[0]?.reason).toContain(
      "already belongs to command-habits",
    );
    expect(rowsOf(path).rules[0]?.domain).toBe("command-habits");
  });

  test("place in the domain is policy, and a taken place is named", () => {
    const path = scratch();
    upsertRules(
      [
        draftOf({ id: "later-rule" }, { ordinal: 5 }),
        draftOf({ id: "first-rule" }, { ordinal: 0 }),
      ],
      "ordered on purpose",
      "sess-1",
      path,
    );

    expect(rowsOf(path).rules.map((rule) => rule.id)).toEqual([
      "first-rule",
      "later-rule",
    ]);

    const clash = upsertRules(
      [draftOf({ id: "third-rule" }, { ordinal: 0 })],
      "pushed in front",
      "sess-1",
      path,
    );
    expect(clash.changed).toBe(0);
    expect(clash.refused[0]?.reason).toContain("held by first-rule");
  });

  test("a removed rule's id is spent, so the history keeps its parent", () => {
    const path = scratch();
    upsertRules([draftOf()], "first", "sess-1", path);
    const stored = rowsOf(path).rules[0]!;
    const removed = removeRule(
      stored,
      "the habit stopped happening",
      "sess-1",
      path,
    );
    expect(removed.error).toBe("");

    const wrote = upsertRules(
      [draftOf({}, { expectedVersion: stored.version })],
      "wrote it back",
      "sess-2",
      path,
    );
    expect(wrote.changed).toBe(0);
    expect(wrote.refused[0]?.reason).toContain("id is spent");
  });
});

describe("a rule the store wrote, run by the engine", () => {
  test("the row a tool wrote is the row that stops a call", async () => {
    const path = scratch();
    const wrote = upsertRules(
      [
        draftOf({
          id: "test-run-cut",
          message: "Run the suite and read its whole answer.",
          query: "(pipeline (command name: (command_name) @cut))",
          capture: "cut",
          filters: [
            {
              regex: "^(?:[a-z]*grep|egrep|sed|awk|head|sort|uniq|wc)$",
              capture: "cut",
            },
            {
              regex:
                '(?:^|(?<=[;&|(`]))[ \\t]*bun[ \\t]+test\\b(?:[^|;\\n"\']|"[^"]*")*\\|[ \\t]*(?:[a-z]*grep|sed|awk|head|sort|uniq|wc)\\b',
              capture: "$",
              flags: "m",
            },
          ],
        }),
      ],
      "991 cut runs were followed by the same tests again",
      "sess-1",
      path,
    );
    expect(wrote.error).toBe("");

    registerGuardrailRules(rowsOf(path).rules);
    await warmGuardrails();

    const stopped = await evaluateToolCall({
      toolName: "bash",
      toolCallId: "call-1",
      input: {
        command: 'bun test src/lib/gpuix-libs.test.ts 2>&1 | grep -E "(fail)"',
      },
    });
    expect(stopped.skip).toBeNull();
    const primary = stopped.primary;
    expect(primary, "the written rule stopped nothing").not.toBeNull();
    expect(primary!.ruleId).toBe("test-run-cut");
    expect(primary!.message).toBe("Run the suite and read its whole answer.");

    const reason = blockReasonOf(primary!);
    expect(reason).toContain("blocked(guardrails/command-habits)");
    expect(reason).toContain("[test-run-cut on command");

    for (const [command, why] of [
      [
        "bun test src/lib/gpuix-libs.test.ts 2>&1 | tail -20",
        "a tail is not a cut",
      ],
      [
        'grep -rn "bun test" src | head -20',
        "a grep whose pattern names a runner is a search",
      ],
      ["bun test src/lib/gpuix-libs.test.ts", "the run whole"],
    ] as const) {
      const released = await evaluateToolCall({
        toolName: "bash",
        toolCallId: `call-${why.length}`,
        input: { command },
      });
      expect(released.primary, `${command} — ${why}`).toBeNull();
    }
  });
});
