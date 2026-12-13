// The code-quality tools answer by running the `fallow` and `inspect` analysers, which
// `lib/cli` shells out to. These tests stand at that lib seam: the fallow and review
// functions are mocked, so each tool's own reading of the answer — the table, the counts,
// and the words it falls back to when the analyser is missing — all run for real.
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  fallowComplexity,
  fallowDeadCode,
  fallowDupes,
  fallowInspect,
  fallowTrace,
} from "../lib/fallow";
import { inspectDiff } from "../lib/review";
import { codeComplexityCommand } from "./codeComplexity";
import { codeDeadCodeCommand } from "./codeDeadCode";
import { codeDuplicatesCommand } from "./codeDuplicates";
import { codeReviewCommand } from "./codeReview";
import { codeSymbolInspectCommand } from "./codeSymbolInspect";
import { codeSymbolReferencesCommand } from "./codeSymbolReferences";

vi.mock("../lib/fallow", () => ({
  fallowComplexity: vi.fn(),
  fallowDeadCode: vi.fn(),
  fallowDupes: vi.fn(),
  fallowInspect: vi.fn(),
  fallowTrace: vi.fn(),
}));
vi.mock("../lib/review", () => ({ inspectDiff: vi.fn() }));

const complexity = vi.mocked(fallowComplexity);
const deadCode = vi.mocked(fallowDeadCode);
const dupes = vi.mocked(fallowDupes);
const surface = vi.mocked(fallowInspect);
const trace = vi.mocked(fallowTrace);
const review = vi.mocked(inspectDiff);

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const execute = (
    command as { execute: (...args: unknown[]) => Promise<unknown> }
  ).execute;
  const result = (await execute("call", params, undefined, undefined, {})) as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

beforeEach(() => {
  complexity.mockReset();
  deadCode.mockReset();
  dupes.mockReset();
  surface.mockReset();
  trace.mockReset();
  review.mockReset();
});

describe("code-complexity", () => {
  test("it answers with the functions over the thresholds and how many it read", async () => {
    complexity.mockResolvedValue({
      status: "ok",
      error: "",
      above_threshold: 1,
      functions_analyzed: 4,
      thresholds: { cyclomatic: 10, cognitive: 15, crap: 30 },
      rows: [
        {
          path: "src/parse.ts",
          symbol: "parseDate",
          at: "10-52",
          cyclomatic: 24,
          cognitive: 31,
          crap: 41.6,
          lines: 42,
          exceeded: "cc",
          severity: "high",
        },
      ],
    } as never);
    const answer = await call(codeComplexityCommand, { path: "src" });
    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("parseDate");
    expect(answer.text).toContain("1 function of 4 analyzed");
    expect(answer.text).toContain("CC 10");
  });

  test("it carries the analyser's words when the run did not go well", async () => {
    complexity.mockResolvedValue({
      status: "failed",
      error: "fallow is not installed or not on PATH",
    } as never);
    const answer = await call(codeComplexityCommand, {});
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("fallow is not installed or not on PATH");
  });
});

describe("code-dead-code", () => {
  test("it answers with each unused thing and the counts by kind", async () => {
    deadCode.mockResolvedValue({
      status: "ok",
      error: "",
      total_issues: 2,
      counts: [
        { kind: "unused export", count: 1 },
        { kind: "unused file", count: 1 },
      ],
      rows: [
        {
          kind: "export",
          path: "src/a.ts",
          symbol: "orphan",
          at: "5",
          severity: "low",
          fixable: true,
        },
        {
          kind: "file",
          path: "src/b.ts",
          symbol: "",
          at: "1",
          severity: "high",
          fixable: false,
        },
      ],
    } as never);
    const answer = await call(codeDeadCodeCommand, {});
    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("orphan");
    expect(answer.text).toContain("2 issues — 1 unused export, 1 unused file");
  });

  test("it says nothing unused was found when the analyser came back empty", async () => {
    deadCode.mockResolvedValue({ status: "empty", error: "" } as never);
    const answer = await call(codeDeadCodeCommand, {});
    expect(answer.details.status).toBe("empty");
    expect(answer.text).toContain("nothing unused found");
  });
});

describe("code-duplicates", () => {
  test("it answers with each clone group and where every instance sits", async () => {
    dupes.mockResolvedValue({
      status: "ok",
      error: "",
      total_lines: 100,
      duplication_percentage: 20,
      clone_groups: 1,
      clone_instances: 2,
      rows: [
        {
          fingerprint: "fp-1",
          lines: 10,
          tokens: 50,
          spread: 2,
          instances: [
            { file: "src/a.ts", from: 1, to: 10 },
            { file: "src/b.ts", from: 20, to: 29 },
          ],
          fixable: false,
        },
      ],
    } as never);
    const answer = await call(codeDuplicatesCommand, {});
    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("fp-1");
    expect(answer.text).toContain("1 group across 2 instances");
    expect(answer.text).toContain("src/a.ts:1-10");
    expect(answer.text).toContain("20.00%");
  });

  test("it says no clone groups were found when there are none", async () => {
    dupes.mockResolvedValue({
      status: "empty",
      error: "",
      duplication_percentage: 0,
    } as never);
    const answer = await call(codeDuplicatesCommand, {});
    expect(answer.details.status).toBe("empty");
    expect(answer.text).toContain("no clone groups found");
  });
});

describe("code-review", () => {
  test("it answers with what the change touches, riskiest first", async () => {
    review.mockResolvedValue({
      status: "ok",
      error: "",
      target: "HEAD~1",
      entities_changed: 1,
      risk_counts: [{ kind: "high", count: 1 }],
      entities_in_graph: 3,
      rows: [
        {
          risk: "high",
          entity: "doThing",
          type: "function",
          file: "src/a.ts",
          at: "1-9",
          score: 8.5,
          blast: 3,
          dependents: 2,
          change: "modified",
          public_api: true,
        },
      ],
    } as never);
    const answer = await call(codeReviewCommand, { target: "HEAD~1" });
    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("doThing");
    expect(answer.text).toContain("1 entity changed — 1 high");
    expect(answer.text).toContain("8.50");
  });

  test("it names the target it was told to review when nothing changed", async () => {
    review.mockResolvedValue({
      status: "empty",
      error: "",
      target: "main",
      risk_counts: [],
    } as never);
    const answer = await call(codeReviewCommand, { target: "main" });
    expect(answer.details.status).toBe("empty");
    expect(answer.text).toContain("no entities changed in main");
  });

  test("it refuses a review with nothing to review", async () => {
    const answer = await call(codeReviewCommand, { target: "  " });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: target");
    expect(review).not.toHaveBeenCalled();
  });
});

describe("code-symbol-inspect", () => {
  test("it answers with what the file exports and who reads it", async () => {
    surface.mockResolvedValue({
      status: "ok",
      error: "",
      reason: "",
      export_count: 1,
      import_count: 0,
      imported_by_count: 2,
      rows: [
        {
          name: "parseDate",
          kind: "function",
          consumers: 2,
          at: "3",
          type_only: false,
        },
      ],
      hotspots: [],
    } as never);
    const answer = await call(codeSymbolInspectCommand, { path: "src/a.ts" });
    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("parseDate");
    expect(answer.text).toContain("1 export — read by 2 file(s), imports 0.");
  });

  test("it reads the file's own complexity hotspots when it has them", async () => {
    surface.mockResolvedValue({
      status: "ok",
      error: "",
      reason: "",
      export_count: 1,
      import_count: 0,
      imported_by_count: 1,
      rows: [
        {
          name: "go",
          kind: "function",
          consumers: 1,
          at: "1",
          type_only: false,
        },
      ],
      hotspots: [
        {
          path: "src/a.ts",
          symbol: "go",
          at: "1-40",
          cyclomatic: 20,
          cognitive: 22,
          crap: 30.4,
          lines: 39,
          exceeded: "cc",
          severity: "high",
          fixable: true,
          meter: { score: 0, worst: 0 },
        },
      ],
    } as never);
    const answer = await call(codeSymbolInspectCommand, { path: "src/a.ts" });
    expect(answer.text).toContain("complexity in this file");
    expect(answer.text).toContain("go");
  });

  test("it refuses a file it was not told to read", async () => {
    const answer = await call(codeSymbolInspectCommand, { path: "" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: path");
    expect(surface).not.toHaveBeenCalled();
  });
});

describe("code-symbol-references", () => {
  test("it answers with who calls the symbol and what it calls", async () => {
    trace.mockResolvedValue({
      status: "ok",
      error: "",
      reason: "",
      file: "src/a.ts",
      symbol: "parseDate",
      depth: 2,
      caller_count: 1,
      callee_count: 1,
      unresolved_count: 0,
      callers: [
        {
          name: "main",
          file: "src/b.ts",
          at: "1",
          depth: 1,
          type_only: false,
          via: "import",
        },
      ],
      callees: [
        {
          name: "fmt",
          file: "src/a.ts",
          at: "9",
          depth: 1,
          type_only: false,
          via: "call",
        },
      ],
    } as never);
    const answer = await call(codeSymbolReferencesCommand, {
      symbol: "src/a.ts:parseDate",
    });
    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("callers — 1 caller");
    expect(answer.text).toContain("main");
    expect(answer.text).toContain(
      "1 caller walk up to the symbol and 1 callee walk down",
    );
  });

  test("it refuses a bare name with no file to read it from", async () => {
    const answer = await call(codeSymbolReferencesCommand, {
      symbol: "parseDate",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("FILE:SYMBOL");
    expect(trace).not.toHaveBeenCalled();
  });

  test("it refuses a symbol with nothing in it", async () => {
    const answer = await call(codeSymbolReferencesCommand, { symbol: "  " });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: symbol");
    expect(trace).not.toHaveBeenCalled();
  });
});
