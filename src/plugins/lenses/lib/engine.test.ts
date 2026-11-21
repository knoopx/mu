import { describe, expect, test } from "bun:test";

import {
  blockStatementOf,
  callAnswerOf,
  callPreviewOf,
  cardPaints,
  headerCarries,
  lensOutputOf,
  lensesFiredFor,
  statementOf,
} from "./engine";
import { commandShapeOf } from "../../core/lib/lenses/command";
import { harnessNoteOf, segmentsOf } from "./segment";
import { linesOf } from "../../core/lib/lenses/text";
import type { CallShape } from "../../core/lib/lenses/types";

const command = (command: string, output: string): CallShape => ({
  tool: "bash",
  status: "ok",
  phase: "done",
  args: { command },
  path: "",
  command,
  shape: commandShapeOf(command),
  output,
  details: undefined,
});

const LS = [
  "total 4",
  "drwxr-xr-x 1 knoopx users  26 sep 13 03:54 .",
  "-rw-r--r-- 1 knoopx users 122 sep 13 03:54 subtasks.json",
];

const SUMMARY = [
  " Test Files  1 failed | 7 passed (8)",
  "      Tests  3 failed | 44 passed (47)",
  "   Duration  2.66s",
];

const MIXED = [...LS, "=== tests ===", ...SUMMARY].join("\n");

const keptOf = (output: string): number =>
  harnessNoteOf(linesOf(output)).kept.length;

describe("which lens reads an answer", () => {
  test("one call's two answers get two readings, in the order they printed", () => {
    const result = lensOutputOf(
      "ls -la state/; echo '=== tests ==='; bun vitest run",
      MIXED,
    );

    expect(result).not.toBeNull();

    expect(result?.parts.map((part) => part.kind)).toEqual([
      "lens",
      "rule",
      "lens",
    ]);

    const rule = result?.parts[1];
    if (rule?.kind !== "rule") throw new Error("expected a rule");

    expect(rule.label).toBe("tests");

    const second = result?.parts[2];
    if (second?.kind !== "lens") throw new Error("expected a reading");
    expect(second.reading.caption).toContain("47 tests");
  });

  test("a reading never eats the answer it did not read", () => {
    const command = "ls -la; echo === tests ===; bun vitest run";
    const result = lensOutputOf(command, MIXED);
    if (result === null) throw new Error("expected a reading");

    const lines = result.parts.reduce(
      (sum, part) =>
        sum +
        (part.kind === "print"
          ? part.lines.length
          : part.kind === "lens"
            ? part.reading.consumed
            : 0),
      0,
    );
    const rules = segmentsOf(harnessNoteOf(linesOf(MIXED)).kept).length - 1;
    expect(lines).toBe(keptOf(MIXED) - rules);
  });

  test("the lines before a reading print, they do not vanish", () => {
    const output = ["basalt serve: prompt 39600 tokens", "", ...SUMMARY].join(
      "\n",
    );
    const result = lensOutputOf("tail engine.log", output);
    if (result === null) throw new Error("expected a reading");

    expect(result.parts[0]?.kind).toBe("print");
    if (result.parts[0]?.kind !== "print") return;
    expect(result.parts[0].lines[0]).toBe("basalt serve: prompt 39600 tokens");
  });

  test("a reading that stops at a line it cannot show leaves that line printed", () => {
    const result = lensOutputOf(
      "rg -n 'x' src/a.ts",
      [
        "src/a.ts:1:export const a = 1;",
        "src/a.ts:2:export const b = 2;",
        "src/a.ts:4:export const c = 3;",
        "src/a.ts:5:",
        "73",
      ].join("\n"),
    );
    if (result === null) throw new Error("expected a reading");

    const run = result.parts.find((part) => part.kind === "print");
    if (run === undefined || run.kind !== "print")
      throw new Error("the leftover run went missing");
    expect(run.lines).toEqual(["src/a.ts:5:", "73"]);
    const block = result.parts.find((part) => part.kind === "lens")?.reading
      .blocks[0];
    if (block === undefined || block.kind !== "rows")
      throw new Error("the hits went missing");
    expect(block.rows.map((row) => row.secondary)).toEqual([
      "src/a.ts:1",
      "src/a.ts:2",
      "src/a.ts:4",
    ]);
  });

  test("an answer no lens can read stays the answer the program printed", () => {
    expect(lensOutputOf("echo hi", "hello world")).toBeNull();

    expect(
      lensOutputOf(
        "uv run plot.py",
        "blocked(guardrails/uv): Use `uv run --with <dep> script.py`",
      ),
    ).toBeNull();
  });

  test("an answer nothing read but the agent divided by name still says where it divided", () => {
    const named = lensOutputOf(
      "echo 'the draft keeps its own spacing'; echo '=== src ==='; echo 'and the seam is a fact'",
      [
        "the draft keeps its own spacing",
        "",
        "=== src ===",
        "and the seam is a fact",
        "about where one answer stopped",
      ].join("\n"),
    );
    if (named === null) throw new Error("expected a divided answer");
    const rule = named.parts.find((part) => part.kind === "rule");
    if (rule === undefined || rule.kind !== "rule")
      throw new Error("the seam went missing");
    expect(rule.label).toBe("src");

    const runs = named.parts.filter((part) => part.kind === "print");
    if (runs[0]?.kind !== "print")
      throw new Error("the first run went missing");
    expect(runs[0].lines).toEqual(["the draft keeps its own spacing", ""]);
  });

  test("a line of marks with no name divides nothing and draws no hairline", () => {
    const bare = lensOutputOf(
      'echo "the draft keeps its own spacing"; echo "==="; echo "and nothing else stands"',
      [
        "the draft keeps its own spacing",
        "",
        "===",
        "and nothing else stands",
        "over the two runs",
      ].join("\n"),
    );
    expect(bare).toBeNull();

    const context = lensOutputOf(
      "rg -n sessionFile src/plugins/core -B2",
      [
        "src/plugins/core/lib/session/chatSession.ts-49-",
        "src/plugins/core/lib/session/chatSession.ts:51:  sessionFile(): string | undefined;",
        "--",
        "src/plugins/core/screens/Chat.tsx-549-   },",
        "--",
        "src/plugins/core/screens/Chat.tsx:550:  });",
      ].join("\n"),
    );
    expect(
      (context?.parts ?? []).filter((part) => part.kind === "rule"),
    ).toHaveLength(0);
  });

  test("a divider the answer never named is drawn between the readings, not printed", () => {
    const result = lensOutputOf(
      'grep -rn "caption:" -A 1 src/lenses; echo ===; grep -rn "caption:" src/core',
      [
        "lenses/json.ts:185:      caption: partsLine(",
        'lenses/json.ts-186-        counted(entries.length, "key"),',
        "--",
        "lenses/commits.ts:88:      caption: partsLine(",
        'lenses/commits.ts-89-        counted(commits.length, "commit"),',
        "===",
        "core/screens/Chat.tsx:575:  // show to draw it,",
        "core/lib/ui/transcriptPoints.test.ts:79: // The chord walks turns;",
      ].join("\n"),
    );
    if (result === null) throw new Error("expected a divided answer");

    expect(result.parts.map((part) => part.kind)).toEqual([
      "lens",
      "rule",
      "lens",
    ]);
    const seam = result.parts[1];
    if (seam === undefined || seam.kind !== "rule")
      throw new Error("the seam went missing");

    expect(seam.label).toBe("");

    expect(
      result.parts.flatMap((part) =>
        part.kind === "print" ? [...part.lines] : [],
      ),
    ).not.toContain("===");
  });

  test("a rule the command echoed at a leftover run's edge is the seam there", () => {
    const result = lensOutputOf(
      "ls -la reports/; echo ---; ls -la agent/",
      [
        "total 4",
        "-rw-r--r-- 1 knoopx users 122 sep 13 03:54 a.json",
        "---",
        "total 8",
        "-rw-r--r-- 1 knoopx users 900 sep 13 03:54 b.json",
      ].join("\n"),
    );
    if (result === null) throw new Error("expected a divided answer");
    expect(result.parts.map((part) => part.kind)).toEqual([
      "print",
      "rule",
      "lens",
    ]);
    const run = result.parts[0];
    if (run === undefined || run.kind !== "print")
      throw new Error("the first run went missing");
    expect(run.lines).toEqual([
      "total 4",
      "-rw-r--r-- 1 knoopx users 122 sep 13 03:54 a.json",
    ]);
  });

  test("a rule the files printed themselves stays a line of them", () => {
    const result = lensOutputOf(
      "sed -n 1,4p notes.md; grep -rn tier src/policy.ts",
      [
        "---",
        "name: policy",
        "tier: global",
        "---",
        'src/policy.ts:12:export const TIER = "global";',
        "src/policy.ts:31:  return TIER;",
      ].join("\n"),
    );
    if (result === null) throw new Error("expected a reading");
    expect(result.parts.map((part) => part.kind)).toEqual(["print", "lens"]);
    const run = result.parts[0];
    if (run === undefined || run.kind !== "print")
      throw new Error("the file's lines went missing");
    expect(run.lines).toEqual(["---", "name: policy", "tier: global", "---"]);
  });

  test("pi's sentence about a stopped command is the row's line, not a line of the answer", () => {
    const output = [
      "utils",
      "=== src ===",
      "bonpreu",
      "",
      "Command exited with code 1",
    ].join("\n");
    const result = lensOutputOf("ls && echo '=== src ===' && ls src", output);
    if (result === null) throw new Error("expected a divided answer");

    expect(result.status).toBe("Command exited with code 1");
    const printed = result.parts.flatMap((part) =>
      part.kind === "print" ? [...part.lines] : [],
    );
    expect(printed).not.toContain("Command exited with code 1");
    if (result.parts[2]?.kind !== "print")
      throw new Error("the second run went missing");
    expect(result.parts[2].lines).toEqual(["bonpreu"]);

    const read = lensOutputOf(
      "ls -la state/",
      `${LS.join("\n")}\n\nCommand exited with code 1`,
    );
    if (read === null) throw new Error("expected a reading");
    expect(read.status).toBe("Command exited with code 1");
  });

  test("the note the harness wrote about a cut answer is the row's note, not a line", () => {
    const output = `${LS.join("\n")}\n\n[Showing lines 1-3 of 40. Full output: /tmp/pi-bash-1.log]`;
    const result = lensOutputOf("ls -la big-dir/", output);
    if (result === null) throw new Error("expected a reading");

    expect(result.note).toContain("/tmp/pi-bash-1.log");
    const printed = result.parts
      .filter((part) => part.kind === "print")
      .flatMap((part) => (part.kind === "print" ? part.lines : []));
    expect(printed.some((line) => line.includes("Showing lines"))).toBe(false);
  });

  test("a long patch stays one patch across its windows", () => {
    const hunks = Array.from({ length: 3 }, (_, file) =>
      [
        `diff --git a/src/f${String(file)}.ts b/src/f${String(file)}.ts`,
        "index 1111111..2222222 100644",
        "--- a/src/f" + String(file) + ".ts",
        "+++ b/src/f" + String(file) + ".ts",
        "@@ -1,2 +1,2 @@",
        "-const a = 1;",
        "+const a = 2;",
      ].join("\n"),
    ).join("\n");

    const result = lensOutputOf("jj diff --git", hunks);
    if (result === null) throw new Error("expected a reading");

    expect(result.parts).toHaveLength(1);
    const patch = result.parts[0];
    if (patch?.kind !== "lens") return;
    expect(patch.reading.caption).toContain("3 files");
    expect(patch.reading.consumed).toBe(21);
  });

  test("the same answer read twice is the same reading, not a second decision", () => {
    const first = lensOutputOf("bun vitest run", SUMMARY.join("\n"));
    expect(first).toBe(lensOutputOf("bun vitest run", SUMMARY.join("\n")));
  });

  test("what the row is told to draw names the lenses that read it", () => {
    expect(lensesFiredFor("ls -la state/", MIXED)).toEqual([
      "listing",
      "tests",
    ]);
    expect(lensesFiredFor("echo hi", "hello world")).toEqual([]);
  });

  test("a column of verdicts is a checklist, not a table whose head is one of them", () => {
    const checks = [
      ["terminal", "yes"],
      ["activity", "NO"],
      ["hourglass_empty", "NO"],
      ["radio_button_checked", "NO"],
      ["description", "yes"],
      ["grid-view", "yes"],
    ]
      .map(([name, verdict]) => `${name.padEnd(22)} ${verdict}`)
      .join("\n");

    expect(lensesFiredFor("check-icons.sh", checks)).toEqual(["checklist"]);

    const call = command("check-icons.sh", checks);
    expect(callPreviewOf(call)).toBe("check-icons.sh · 6 names · 3 no · 3 ok");
  });

  test("a command that printed a source file is read as that file, not as text", () => {
    const source = [
      'import { describe, expect, test } from "bun:test";',
      "",
      'describe("a lens", () => {',
      '  test("reads a listing", () => expect(1).toBe(1));',
      "});",
    ].join("\n");

    expect(
      lensesFiredFor("sed -n '1,120p' test/ui/lensRows.test.tsx", source),
    ).toEqual(["source"]);
    const call = command("sed -n '1,120p' test/ui/lensRows.test.tsx", source);

    expect(callPreviewOf(call)).toBe(
      "sed -n '1,120p' test/ui/lensRows.test.tsx",
    );
  });
});

describe("where a reading's figures stand", () => {
  test("one reading states itself on the header, beside the command that printed it", () => {
    const call = command("bun vitest run", SUMMARY.join("\n"));

    expect(callPreviewOf(call)).toBe(
      "bun vitest run · 47 tests · 3 failed · 8 files · 2.66s",
    );

    expect(cardPaints(callAnswerOf(call)!)).toBe(false);
  });

  test("a command written over several lines still states itself on one", () => {
    const heredoc = command(
      [
        "cat > /tmp/extcheck3.ts <<'EOF'",
        'import { z } from "zod";',
        "export const id = z.string();",
        "EOF",
      ].join("\n"),

      ["{", '  "name": "extcheck",', '  "keys": ["name", "keys"]', "}"].join(
        "\n",
      ),
    );

    const answer = callAnswerOf(heredoc);
    const part = answer?.parts[0];
    if (answer === null || part === undefined)
      throw new Error("expected a reading to state itself");
    const line = callPreviewOf(heredoc);
    if (line === null) throw new Error("expected the reading to state itself");

    expect(line.includes("\n")).toBe(false);

    expect(
      line.startsWith("cat > /tmp/extcheck3.ts <<'EOF' import { z } from"),
    ).toBe(true);

    expect(line.endsWith(` \u00b7 ${statementOf(part)}`)).toBe(true);
  });

  test("a reading that left rows behind still leaves them to the card", () => {
    const call = command("ls -la state/", LS.join("\n"));

    expect(callPreviewOf(call)).toBe(
      "ls -la state/ · 2 entries · 1 dir · 122 B",
    );
    expect(cardPaints(callAnswerOf(call)!)).toBe(true);
  });

  test("several readings each state themselves, where their blocks stand", () => {
    const call = command("ls -la; echo '=== tests ==='; bun vitest run", MIXED);
    const result = callAnswerOf(call)!;

    expect(callPreviewOf(call)).toBeNull();
    expect(headerCarries(result)).toBe(false);

    expect(result.parts.map(statementOf)).toEqual([
      "2 entries · 1 dir · 122 B",
      "",
      "47 tests · 3 failed · 8 files · 2.66s",
    ]);
    expect(cardPaints(result)).toBe(true);
  });

  test("a search's figures ride the header and never count the hits under themselves", () => {
    const out = [
      "src/a.ts:1:one",
      "src/a.ts:2:two",
      "=== second ===",
      "src/b.ts:7:three",
      "src/b.ts:8:four",
    ].join("\n");
    const result = lensOutputOf(
      "rg -n one src; echo '=== second ==='; rg -n two",
      out,
    )!;

    expect(result.parts.map(statementOf)).toEqual([
      "2 hits · 1 file",
      "",
      "2 hits · 1 file",
    ]);
    expect(result.parts.map(blockStatementOf)).toEqual(["", "", ""]);

    expect(cardPaints(result)).toBe(true);

    const hits = "src/a.ts:1:one\nsrc/a.ts:2:two";
    expect(callPreviewOf(command("rg -n one src/a.ts", hits))).toBe(
      "rg -n one src/a.ts · 2 hits · 1 file",
    );
    expect(
      lensOutputOf("rg -n one src/a.ts", hits)!.parts.map(blockStatementOf),
    ).toEqual([""]);
  });

  test("what a search's budget left off the plate stands nowhere", () => {
    const out = Array.from(
      { length: 40 },
      (_, i) => `src/a.ts:${String(i + 1)}:hit`,
    ).join("\n");
    const result = lensOutputOf("rg -n hit src", out)!;

    expect(result.parts.map(blockStatementOf)).toEqual([""]);
  });

  test("an answer nothing read states nothing, and its text stands as printed", () => {
    const call = command("echo hi", "hello world");

    expect(callPreviewOf(call)).toBeNull();

    expect(callAnswerOf(call)).toBeNull();
  });
});

const checkedEdit = (diagnostics: unknown[]): CallShape => ({
  tool: "edit",
  status: "ok",
  phase: "done",
  args: { path: "src/a.ts" },
  path: "src/a.ts",
  command: "",
  shape: commandShapeOf(""),
  output:
    "Successfully replaced 1 block(s).\ntsc --noEmit reported:\nsrc/a.ts(2,11): error TS2304: Cannot find name 'z'.",
  details: {
    patch: ["@@ -1,2 +1,2 @@", "-const y = x;", "+const y = x + z;"].join("\n"),
    diagnostics,
  },
});

describe("a call whose tool checked what it wrote", () => {
  test("the patch and the findings both stand on the card", () => {
    const call = checkedEdit([
      {
        file: "src/a.ts",
        line: 2,
        column: 11,
        code: "TS2304",
        severity: "error",
        message: "Cannot find name 'z'.",
      },
    ]);
    const answer = callAnswerOf(call);

    expect(answer?.readBy).toEqual(["patch-left"]);
    const blocks = answer?.parts.flatMap((part) =>
      part.kind === "call"
        ? part.reading.blocks.map((block) => block.kind)
        : [],
    );
    expect(blocks).toEqual(["patch", "findings"]);

    expect(cardPaints(answer!)).toBe(true);
  });

  test("the header says what the checker said, and the patch counts nothing", () => {
    const call = checkedEdit([
      {
        file: "src/a.ts",
        line: 2,
        column: 11,
        code: "TS2304",
        severity: "error",
        message: "Cannot find name 'z'.",
      },
    ]);

    expect(callPreviewOf(call)).toBe("src/a.ts · 1 error");
  });

  test("a call with nothing found in it states nothing and paints one plate", () => {
    const call = checkedEdit([]);

    expect(callPreviewOf(call)).toBe("src/a.ts");
    const blocks = callAnswerOf(call)?.parts.flatMap((part) =>
      part.kind === "call"
        ? part.reading.blocks.map((block) => block.kind)
        : [],
    );
    expect(blocks).toEqual(["patch"]);
  });
});
