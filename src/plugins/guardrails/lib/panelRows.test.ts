import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openGuardrailsDb } from "./db";
import {
  guardrailPanelRows,
  guardrailStatusText,
  guardrailsEmptyText,
  rulesInDomain,
} from "./panelRows";
import { armedOf } from "./permit";
import { readGuardrailStore, suitesOf } from "./read";
import {
  deleteFixtures,
  removeRule,
  setDomainArmed,
  setRuleArmed,
  upsertFixtures,
} from "./write";
import type { GuardrailsSnapshot, StoredGuardrailRule } from "../types";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";

const option = (
  row: ComposerPanelRow,
): Extract<ComposerPanelRow, { kind: "option" }> => {
  expect(row.kind).toBe("option");
  return row as Extract<ComposerPanelRow, { kind: "option" }>;
};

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
  message: `Run \`bun ${id}\` instead`,
  filters: [{ regex: `\\b${id}\\b`, capture: "$" }],
  ordinal: 0,
  armed: true,
  version: 1,
  writeReason: "written by the test",
  createdAt: NOW,
  updatedAt: NOW,
  deletedAt: null,
  ...over,
});

const snapshotOf = (
  rules: readonly StoredGuardrailRule[],
  over: Partial<GuardrailsSnapshot> = {},
): GuardrailsSnapshot => ({
  store: "~/.local/state/mu/guardrails.db",
  error: "",
  domains: [...new Set(rules.map((rule) => rule.domain))].map((name) => ({
    name,
    armed: true,
  })),
  rules,
  refused: 0,
  hits: [],
  engine: { phase: "ready", bootMs: 5, grammars: ["bash"] },
  relaxed: [],
  ...over,
});

const scratchDb = (): { path: string; seed: () => void } => {
  const dir = mkdtempSync(join(tmpdir(), "mu-guardrails-"));
  const path = join(dir, "guardrails.db");
  const opened = openGuardrailsDb(path);
  if (opened.db === null) throw new Error(opened.error);
  const db = opened.db;
  return {
    path,
    seed: () => {
      db.run(
        "INSERT INTO guardrail_domains (name, armed, created_at, updated_at) VALUES ('packages', 1, ?, ?)",
        [NOW, NOW],
      );
      for (const [ordinal, id] of [
        "pkg-npm-i",
        "pkg-bun-g",
        "pkg-npx",
      ].entries())
        db.run(
          `INSERT INTO guardrail_rules (id, domain, ordinal, language, query, capture, message, filters_json, armed, version, write_reason, created_at, updated_at)
           VALUES (?, 'packages', ?, 'bash', '(command) @root', 'root', ?, '[]', 1, 1, 'seeded', ?, ?)`,
          [id, ordinal, `Use bun for ${id}`, NOW, NOW],
        );
      db.run(
        `INSERT INTO guardrail_fixtures (id, domain, ordinal, event_type, tool, input_json, expect_block, version, write_reason, created_at, updated_at)
         VALUES ('block-npm-i', 'packages', 0, 'tool_call', 'bash', '{"command":"npm i zod"}', 1, 1, 'seeded', ?, ?)`,
        [NOW, NOW],
      );
    },
  };
};

const rowsOfTable = (path: string, sql: string): Record<string, unknown>[] => {
  const opened = openGuardrailsDb(path);
  if (opened.db === null) throw new Error(opened.error);
  return opened.db.query(sql).all() as unknown as Record<string, unknown>[];
};

const cleanup: string[] = [];
afterEach(() => {
  void cleanup.shift();
});

describe("the panel's rows", () => {
  const rules = [
    ruleOf("pkg-npm-i", "packages"),
    ruleOf("pkg-bun-g", "packages", {
      language: "tsx",
      message: "Use `bunx` to run a package once",
    }),
    ruleOf("sleep-bare", "processes", { armed: false }),
  ];

  test("the domain level lists each domain with its rule count", () => {
    const rows = guardrailPanelRows(snapshotOf(rules));
    expect(rows.map((row) => row.key)).toEqual([
      "domain:packages",
      "domain:processes",
    ]);
    const packages = option(rows[0]!);
    expect(packages.figures?.[0]?.text).toBe("2 rules");
    expect(packages.picked).toBe(true);
  });

  test("Tab's level lists the rules of one domain, each armed on its own", () => {
    const snapshot = snapshotOf(rules);
    const rows = guardrailPanelRows(snapshot, "", "rules", "packages");
    expect(rows.map((row) => row.key)).toEqual([
      "rule:pkg-npm-i",
      "rule:pkg-bun-g",
    ]);
    expect(option(rows[0]!).description).toContain("bun");
    expect(armedOf(snapshot, rules[2]!)).toBe(false);
  });

  test("the filter matches a rule id, its language and its message", () => {
    const snapshot = snapshotOf(rules);
    expect(
      guardrailPanelRows(snapshot, "bunx", "rules", "packages").map(
        (row) => row.key,
      ),
    ).toEqual(["rule:pkg-bun-g"]);
    expect(
      guardrailPanelRows(snapshot, "processes").map((row) => row.key),
    ).toEqual(["domain:processes"]);
  });

  test("the status line says what the level can switch", () => {
    const snapshot = snapshotOf(rules, {
      domains: [
        { name: "packages", armed: true },
        { name: "processes", armed: false },
      ],
    });

    expect(guardrailStatusText(snapshot, "", 2, "domains")).toBe(
      "guardrails · 1 of 2 domains armed",
    );
    expect(guardrailStatusText(snapshot, "", 2, "rules", "packages")).toBe(
      "packages · 2 of 2 rules armed",
    );

    expect(guardrailStatusText(snapshot, "bunx", 1, "rules", "packages")).toBe(
      "packages · 2 of 2 rules armed · 1 of 2 rules match",
    );
  });

  test("the foot goes quiet about the parser, and counts a stopped call only when one stopped", () => {
    const ready = snapshotOf(rules);
    expect(guardrailStatusText(ready, "", 2, "domains")).not.toMatch(/parser/);
    expect(guardrailStatusText(ready, "", 2, "domains")).not.toMatch(
      /\d+ rows/,
    );
    expect(guardrailStatusText(ready, "", 2, "domains")).not.toContain(
      "calls stopped",
    );

    expect(
      guardrailStatusText(
        snapshotOf(rules, {
          engine: { phase: "loading", bootMs: 0, grammars: [] },
        }),
        "",
        2,
        "domains",
      ),
    ).toContain("parser loading");
  });

  test("a person's session stand-down shows on the row and in the status line", () => {
    const snapshot = snapshotOf(rules, {
      relaxed: [
        { kind: "rule", name: "pkg-npm-i", scope: "session", left: -1 },
        { kind: "domain", name: "processes", scope: "session", left: -1 },
      ],
    });

    expect(armedOf(snapshot, rules[0]!)).toBe(false);
    expect(armedOf(snapshot, rules[1]!)).toBe(true);

    const rows = guardrailPanelRows(snapshot, "", "rules", "packages");
    expect(option(rows[0]!).picked).toBe(false);
    expect(option(rows[1]!).picked).toBe(true);

    const status = guardrailStatusText(snapshot, "", 2, "domains");
    expect(status).toContain("2 rows stood down for the session");
    expect(status).not.toContain("permit");
  });

  test("a held one-call permit is counted, and leaves the row armed", () => {
    const snapshot = snapshotOf(rules, {
      relaxed: [{ kind: "rule", name: "pkg-npm-i", scope: "once", left: 1 }],
    });

    expect(armedOf(snapshot, rules[0]!)).toBe(true);
    expect(guardrailStatusText(snapshot, "", 2, "domains")).toContain(
      "1 one-call permit held",
    );

    const held = snapshotOf(rules, {
      relaxed: [
        { kind: "domain", name: "packages", scope: "once", left: 2 },
        { kind: "rule", name: "pkg-npm-i", scope: "once", left: 1 },
      ],
    });
    expect(guardrailStatusText(held, "", 2, "domains")).toContain(
      "2 one-call permits held",
    );
  });

  test("a store that refuses is said in the status line, and its rows are not invented", () => {
    const snapshot = snapshotOf(rules, {
      error: "unable to open the database file",
      refused: 3,
    });
    const status = guardrailStatusText(snapshot, "", 2);
    expect(status).toContain("unable to open the database file");
    expect(status).toContain("3 rows the store refuses");
    expect(guardrailsEmptyText(snapshot)).not.toContain("No domains");
  });

  test("a rule row carries its own correction, so no band has to hold it", () => {
    const rows = guardrailPanelRows(snapshotOf(rules), "", "rules", "packages");
    const rule = option(rows[1]!);
    expect(rule.label).toBe("pkg-bun-g");
    expect(rule.description).toBe("Use `bunx` to run a package once");
  });

  test("an empty suite says which domain is empty", () => {
    const snapshot = snapshotOf(rules);
    expect(guardrailsEmptyText(snapshot, "rules", "sleep")).toBe(
      "sleep holds no rules",
    );
    expect(guardrailsEmptyText(snapshotOf([]))).toContain("guardrails.db");
  });

  test("rulesInDomain keeps the store's order, which is the order a block message is chosen in", () => {
    expect(
      rulesInDomain(snapshotOf(rules), "packages").map((rule) => rule.id),
    ).toEqual(["pkg-npm-i", "pkg-bun-g"]);
  });
});

describe("the store's writes", () => {
  test("arming a domain is a column, and the read sees it", () => {
    const { path, seed } = scratchDb();
    seed();
    expect(
      setDomainArmed("packages", false, "flipped in the panel", path).error,
    ).toBe("");
    const read = readGuardrailStore(path);
    expect(read.domains[0]?.armed).toBe(false);
    expect(read.rules.every((rule) => rule.armed)).toBe(true);
  });

  test("arming one rule leaves its domain alone, and writes the revision that says why", () => {
    const { path, seed } = scratchDb();
    seed();
    const rule = readGuardrailStore(path).rules.find(
      (entry) => entry.id === "pkg-npx",
    )!;
    expect(
      setRuleArmed(rule, false, "flipped in the panel", null, path).changed,
    ).toBe(1);
    const read = readGuardrailStore(path);
    const after = read.rules.find((entry) => entry.id === "pkg-npx")!;
    expect(after.armed).toBe(false);
    expect(after.version).toBe(2);
    expect(read.rules.find((entry) => entry.id === "pkg-npm-i")?.armed).toBe(
      true,
    );
    const revisions = rowsOfTable(
      path,
      "SELECT version, action, write_reason FROM guardrail_rule_revisions WHERE rule_id = 'pkg-npx' ORDER BY version",
    );
    expect(revisions.map((row) => row.action)).toEqual(["disarm"]);
    expect(revisions[0]?.write_reason).toBe("flipped in the panel");
  });

  test("removing a rule stamps the row, so its revisions keep their parent", () => {
    const { path, seed } = scratchDb();
    seed();
    const rule = readGuardrailStore(path).rules.find(
      (entry) => entry.id === "pkg-bun-g",
    )!;
    expect(
      removeRule(rule, "removed from the guardrails panel", null, path).changed,
    ).toBe(1);
    const read = readGuardrailStore(path);
    expect(read.rules.map((entry) => entry.id)).toEqual([
      "pkg-npm-i",
      "pkg-npx",
    ]);
    const stamped = rowsOfTable(
      path,
      "SELECT deleted_at FROM guardrail_rules WHERE id = 'pkg-bun-g'",
    );
    expect(typeof stamped[0]?.deleted_at).toBe("number");
    const actions = rowsOfTable(
      path,
      "SELECT action FROM guardrail_rule_revisions WHERE rule_id = 'pkg-bun-g' ORDER BY version",
    ).map((row) => row.action);
    expect(actions).toContain("remove");
  });

  test("a case is added, updated in place and deleted, each with a revision", () => {
    const { path, seed } = scratchDb();
    seed();
    const fixture = {
      id: "block-npm-run",
      domain: "packages",
      event: {
        type: "tool_call",
        toolName: "bash",
        input: { command: "npm run build" },
      },
      expected: { block: true, reason_contains: "bun run" },
    };
    expect(
      upsertFixtures([fixture], "written by the test", null, path).changed,
    ).toBe(1);
    expect(
      upsertFixtures(
        [{ ...fixture, expected: { block: false } }],
        "written by the test",
        null,
        path,
      ).changed,
    ).toBe(1);
    let read = readGuardrailStore(path);
    const added = read.fixtures.find((entry) => entry.id === "block-npm-run")!;
    expect(added.expected.block).toBe(false);
    expect(added.version).toBe(2);
    expect(added.ordinal).toBe(1);
    expect(
      deleteFixtures(
        "packages",
        ["block-npm-run"],
        "written by the test",
        null,
        path,
      ).changed,
    ).toBe(1);
    read = readGuardrailStore(path);
    expect(read.fixtures.map((entry) => entry.id)).toEqual(["block-npm-i"]);
    const actions = rowsOfTable(
      path,
      "SELECT action FROM guardrail_fixture_revisions WHERE fixture_id = 'block-npm-run' ORDER BY version",
    ).map((row) => row.action);
    expect(actions).toEqual(["write", "write", "delete"]);
  });

  test("a rule for a domain that has no row is refused, because the foreign keys are on", () => {
    const { path, seed } = scratchDb();
    seed();
    const opened = openGuardrailsDb(path);
    if (opened.db === null) throw new Error(opened.error);
    expect(() =>
      opened.db!.run(
        `INSERT INTO guardrail_rules (id, domain, ordinal, language, query, capture, message, filters_json, armed, version, write_reason, created_at, updated_at)
         VALUES ('orphan', 'nowhere', 0, 'bash', '(command) @root', 'root', 'x', '[]', 1, 1, 'test', 0, 0)`,
      ),
    ).toThrow();
  });

  test("a suite is read by domain, in the order the store keeps it", () => {
    const { path, seed } = scratchDb();
    seed();
    const read = readGuardrailStore(path);
    const suites = suitesOf(read.fixtures);
    expect([...suites.keys()]).toEqual(["packages"]);
    expect(suites.get("packages")?.[0]?.id).toBe("block-npm-i");
    expect(suitesOf(read.fixtures, "processes").size).toBe(0);
  });
});
