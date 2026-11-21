import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import type { GuardrailRule } from "../types";
import { guardrailCoverage, type GuardrailCoverage } from "./coverage";
import { guardrailRules, registerGuardrailRules } from "./rules";

const reason = (domain: string, ruleId: string): string =>
  `blocked(guardrails/${domain}): Use \`uv run --with <dependency>\` [${ruleId} on command, matched "python3 x"]`;

const line = (role: string, text: string, when: string): string =>
  JSON.stringify({
    type: "message",
    timestamp: when,
    message: { role, content: [{ type: "text", text }] },
  });

const RULES: GuardrailRule[] = [
  {
    id: "uv-python3",
    domain: "uv",
    message: "Use `uv run --with <dependency>`",
    language: "bash",
    query: "(program) @root",
  },
  {
    id: "sleep-bare",
    domain: "sleep",
    message: "Do not sleep in a command",
    language: "bash",
    query: "(program) @root",
  },
  {
    id: "nohup-bare",
    domain: "nohup",
    message: "Run in the foreground",
    language: "bash",
    query: "(program) @root",
  },

  {
    id: "shell-files-shebang",
    domain: "shell-files",
    message: "Keep the shebang",
    language: "bash",
    query: "(program) @root",
  },
  {
    id: "container-runtime-run",
    domain: "container-runtime",
    message: "No container runs from the agent",
    language: "bash",
    query: "(program) @root",
  },
];

const NOW = Date.parse("2026-11-14T12:00:00.000Z");

const dir = mkdtempSync(join(tmpdir(), "mu-guardrails-coverage-"));

writeFileSync(
  join(dir, "fired.jsonl"),
  [
    line("toolResult", reason("uv", "uv-python3"), "2026-11-14T10:00:00.000Z"),
    line("toolResult", reason("uv", "uv-python3"), "2026-11-14T10:05:00.000Z"),

    line("user", reason("uv", "uv-python3"), "2026-11-14T10:01:00.000Z"),

    line(
      "toolResult",
      "blocked(guardrails/package-manager\nblocked(guardrails/package-manager): … [pnpm-add on command]\n      1 blocked(guardrails/uv)",
      "2026-11-14T10:02:00.000Z",
    ),

    line(
      "toolResult",
      `scanned 3 files\n${reason("uv", "uv-python3")}`,
      "2026-11-14T10:03:00.000Z",
    ),
  ].join("\n") + "\n",
  "utf8",
);
mkdirSync(join(dir, "nested"));
writeFileSync(
  join(dir, "nested", "also-fired.jsonl"),
  [
    line(
      "toolResult",
      reason("sleep", "sleep-bare"),
      "2026-11-13T12:00:00.000Z",
    ),
    line("toolResult", reason("uv", "uv-python3"), "2026-11-13T12:30:00.000Z"),
  ].join("\n") + "\n",
  "utf8",
);

let hadRules: readonly GuardrailRule[];
beforeAll(() => {
  hadRules = guardrailRules();
  registerGuardrailRules(RULES);
});
afterAll(() => registerGuardrailRules(hadRules));

let scan: GuardrailCoverage | null = null;
const run = (): GuardrailCoverage => (scan ??= guardrailCoverage(dir, 0, NOW));
const rows = (): Map<string, GuardrailCoverage["rows"][number]> =>
  new Map(run().rows.map((row) => [row.domain, row]));

describe("a coverage scan", () => {
  test("a tool result opening with a reason is one block", () => {
    expect(run().error).toBeNull();
    expect(rows().get("uv")?.blocks).toBe(3);
  });

  test("the walk reaches a session folder one level down", () => {
    expect(run().files).toBe(2);
    expect(rows().get("sleep")?.blocks).toBe(1);

    expect(rows().get("uv")?.last).toBe("2h");
  });

  test("a quoted reason is not a block, and invents no domain", () => {
    expect(
      run().rows.filter((row) => row.domain.includes("guardrails")),
    ).toEqual([]);
    expect(rows().has("package-manager")).toBe(false);
  });

  test("the busiest domain leads, and the quiet tail is named", () => {
    expect(run().rows.map((row) => row.domain)).toEqual([
      "uv",
      "sleep",
      "container-runtime",
      "nohup",
      "shell-files",
    ]);
  });

  test("a domain with nothing to report says so rather than vanishing", () => {
    expect(rows().get("nohup")?.blocks).toBe(0);
    expect(rows().get("nohup")?.never).toBe(true);
    expect(rows().get("uv")?.never).toBe(false);
  });
});
