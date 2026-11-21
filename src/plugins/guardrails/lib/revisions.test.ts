import { describe, expect, test } from "bun:test";
import { PANEL_REVISION_ROWS, REVISION_REASON_CHARS } from "../constants";
import type { GuardrailRuleRevision, StoredGuardrailRule } from "../types";
import { revisionRowsOf, revisionWordOf, rulePaneFactsOf } from "./revisions";

const rule = (
  over: Partial<StoredGuardrailRule> = {},
): StoredGuardrailRule => ({
  id: "pkg-npm",
  domain: "package-manager",
  language: "bash",
  query: "(command name: (command_name) @name) @command",
  message: "Use Bun equivalents: `bun add`, `bun run`, `bun install`",
  ordinal: 0,
  armed: true,
  version: 3,
  writeReason: "written by hand",
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  ...over,
});

const revision = (
  version: number,
  action: GuardrailRuleRevision["action"],
  over: Partial<GuardrailRuleRevision> = {},
): GuardrailRuleRevision => ({
  ruleId: "pkg-npm",
  version,
  action,
  writeReason: `the ${action} at v${String(version)}`,
  sessionId: "",
  createdAt: 1_700_000_000_000 - version * 3_600_000,
  message: `the sentence as it stood at v${String(version)}`,
  ...over,
});

const pastOf = (versions: readonly number[]): GuardrailRuleRevision[] =>
  [...versions]
    .sort((a, b) => b - a)
    .map((version) => revision(version, version === 1 ? "create" : "update"));

describe("the pane beside the rules", () => {
  test("a version left open for one rule is not carried onto the next", () => {
    const facts = rulePaneFactsOf({
      rule: rule({ id: "pkg-npx", version: 4 }),
      revisions: pastOf([1, 2, 3]).map((entry) => ({
        ...entry,
        ruleId: "pkg-npx",
      })),
      picked: { ruleId: "pkg-npm", version: 3 },
      focused: false,
      emptyText: "",
    });
    expect(facts.at).toBe(0);
    expect(facts.chosen).toBe(3);
    expect(facts.ruleId).toBe("pkg-npx");
  });

  test("the list shows a handful and the bar counts the whole past", () => {
    const facts = rulePaneFactsOf({
      rule: rule({ version: 10 }),
      revisions: pastOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
      picked: null,
      focused: true,
      emptyText: "",
    });
    expect(facts.rows).toHaveLength(PANEL_REVISION_ROWS);
    expect(facts.total).toBe(10);
    expect(facts.chosen).toBe(10);
    expect(facts.live).toBe(10);
    expect(facts.standing).toBe(true);
  });

  test("a past shorter than the rule's number still counts its own number", () => {
    const facts = rulePaneFactsOf({
      rule: rule({ version: 40 }),
      revisions: pastOf([39, 40]),
      picked: null,
      focused: false,
      emptyText: "",
    });
    expect(facts.total).toBe(40);
    expect(facts.rows).toHaveLength(2);
  });

  test("walking off the newest version says the page is not the rule as it stands", () => {
    const facts = rulePaneFactsOf({
      rule: rule({ version: 3 }),
      revisions: pastOf([1, 2, 3]),
      picked: { ruleId: "pkg-npm", version: 2 },
      focused: true,
      emptyText: "",
    });
    expect(facts.chosen).toBe(2);
    expect(facts.standing).toBe(false);

    expect(facts.message).toBe("the sentence as it stood at v2");
  });

  test("a version whose snapshot cannot be read keeps its row and loses its sentence", () => {
    const facts = rulePaneFactsOf({
      rule: rule({ version: 2 }),
      revisions: pastOf([1, 2]).map((entry) =>
        entry.version === 2 ? { ...entry, message: undefined } : entry,
      ),
      picked: { ruleId: "pkg-npm", version: 2 },
      focused: false,
      emptyText: "",
    });
    expect(facts.rows).toHaveLength(2);
    expect(facts.message).toBe("");
    expect(facts.unreadable).toBe(true);

    expect(facts.rows[0]?.label).toBe("v2 · changed");
    expect(facts.rows[0]?.reason).toBe("the update at v2");
  });

  test("no rule under the cursor is no page, and the panel's own words say why", () => {
    const facts = rulePaneFactsOf({
      rule: undefined,
      revisions: pastOf([1]),
      picked: null,
      focused: false,
      emptyText: "no rule matches the words you typed",
    });
    expect(facts.rows).toHaveLength(0);
    expect(facts.at).toBe(-1);
    expect(facts.ruleId).toBe("");
    expect(facts.emptyText).toBe("no rule matches the words you typed");
  });

  test("a rule with no past at all has no rows and no page, and no invented version", () => {
    const facts = rulePaneFactsOf({
      rule: rule({ version: 1 }),
      revisions: [],
      picked: null,
      focused: false,
      emptyText: "move the cursor onto a rule to read its past",
    });
    expect(facts.rows).toHaveLength(0);
    expect(facts.total).toBe(1);
    expect(facts.message).toBe("");
  });
});

describe("a version's row", () => {
  test("the row names the write in the plugin's own words", () => {
    const rows = revisionRowsOf([
      revision(3, "arm"),
      revision(2, "update"),
      revision(1, "create"),
    ]);

    expect(rows.map((row) => row.label)).toEqual([
      "v3 · armed",
      "v2 · changed",
      "v1 · written",
    ]);
    expect(rows.map((row) => row.icon)).toEqual(["shield", "edit-note", "add"]);
    expect(revisionWordOf("disarm")).toBe("disarmed");
    expect(revisionWordOf("remove")).toBe("removed");
  });

  test("the sentence the rule carried at that version rides the row", () => {
    const rows = revisionRowsOf(pastOf([2]));
    expect(rows[0]?.message).toBe("the sentence as it stood at v2");
  });

  test("a reason longer than a row is cut to one line, not wrapped to two", () => {
    const [row] = revisionRowsOf([
      revision(2, "update", { writeReason: "a".repeat(300) }),
    ]);
    expect((row?.reason ?? "").length).toBeLessThanOrEqual(
      REVISION_REASON_CHARS + 1,
    );
    expect(row?.reason).not.toContain("\n");
  });
});
