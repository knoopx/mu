// The figure the nu band draws: what a value becomes, what the chips say, and
// what arrives while a pipeline is still running.
import { describe, expect, test } from "vitest";

import { nuTool } from "../tools/nu";
import { registerNu } from "../register";

// The built-ins come from standing the interpreter up, which is where they come
// from in the app too. The registration is guarded against adding a name twice.
registerNu({
  // The api as the host hands it: the commands core owns, the one door to the
  // model, and the row it draws. `owner` is what a command's family reads.
  commands: { owner: () => "mu" },
  agent: { tool: () => {} },
  log: { rows: () => {} },
} as any);
import { paintOf } from "./answer";
import { listOf, nuOf, recordOf, type NuValue } from "./values";
import { nuPreviewOf, nuViewOf } from "./view";
import { NU_REFUSAL_NOTE, NU_ROWS_DRAWN } from "../constants";
import { FAKE_TMP, fakeDisk } from "../../../../../test/disk";

const rows = listOf([
  recordOf([
    ["name", "app.tsx"],
    ["size", 1200],
  ]),
  recordOf([
    ["name", "README.md"],
    ["size", 640],
  ]),
]);

describe("a value as something to draw", () => {
  test("a list of records is a grid with a column per name", () => {
    const paint = paintOf(rows);
    expect(paint.head).toEqual(["name", "size"]);
    expect(paint.cells).toEqual([
      ["app.tsx", "1200"],
      ["README.md", "640"],
    ]);
    expect([paint.rows, paint.shown]).toEqual([2, 2]);
  });

  test("a ragged list keeps every column and leaves the gaps empty", () => {
    const paint = paintOf(
      listOf([
        recordOf([["a", 1]]),
        recordOf([
          ["b", 2],
          ["a", 3],
        ]),
      ]),
    );
    expect(paint.head).toEqual(["a", "b"]);
    expect(paint.cells).toEqual([
      ["1", ""],
      ["3", "2"],
    ]);
  });

  test("a list of plain values is one column, named `value`", () => {
    expect(paintOf(listOf([1, 2, 3]))).toMatchObject({
      head: ["value"],
      cells: [["1"], ["2"], ["3"]],
      text: "",
    });
  });

  test("a single record is a pair column", () => {
    const paint = paintOf(recordOf([["kind", "nu"]]));
    expect(paint.head).toEqual(["column", "value"]);
    expect(paint.cells).toEqual([["kind", "nu"]]);
  });

  test("a bare value has no columns and stands as text", () => {
    expect(paintOf(42)).toMatchObject({ head: [], cells: [], text: "42" });
    expect(paintOf(null)).toMatchObject({
      head: [],
      cells: [],
      text: "",
      rows: 0,
    });
  });

  test("a long cell is cut to its column, and the row count says so", () => {
    const many = listOf(
      Array.from({ length: NU_ROWS_DRAWN + 7 }, (_unused, index) =>
        recordOf([
          ["n", index],
          ["wide", "w".repeat(200)],
        ]),
      ),
    );
    const paint = paintOf(many);
    expect([paint.rows, paint.shown]).toEqual([
      NU_ROWS_DRAWN + 7,
      NU_ROWS_DRAWN,
    ]);
    expect(paint.cells[0][1].length).toBeLessThanOrEqual(80);
    expect(paint.cells[0][1].endsWith("…")).toBe(true);
  });
});

describe("the figure the band reads", () => {
  const figure = {
    status: "ok",
    kind: "list",
    steps: 24,
    rows: 2,
    shown: 2,
    head: ["name", "size"],
    cells: [
      ["app.tsx", "1200"],
      ["README.md", "640"],
    ],
    text: "",
    commands: ["where", "github-file"],
    snippet: "vcs-log | first 2",
    stages: [],
    error: "",
  };
  const item = {
    kind: "tool" as const,
    id: "1",
    toolCallId: "1",
    name: "nu",
    status: "ok" as const,
    args: { snippet: figure.snippet },
    output: "",
    details: figure,
  };

  test("it reads back with the words and the cells it carried", () => {
    const view = nuViewOf(item.details);
    expect(view?.status).toBe("ok");
    expect(view?.head).toEqual(["name", "size"]);
    expect(view?.cells[1]).toEqual(["README.md", "640"]);
    expect(view?.snippet).toBe("vcs-log | first 2");
  });

  test("details that do not state a nu status are not a nu figure", () => {
    expect(nuViewOf({ status: "quack", head: [] })).toBeNull();
    expect(nuViewOf(undefined)).toBeNull();
    expect(nuViewOf("not a figure")).toBeNull();
  });

  test("the band wears no chips: the header line already states the counts", () => {
    expect(nuPreviewOf(item)).toContain("2 rows");
  });

  test("the preview line states the counts, and does not say the call twice", () => {
    // The snippet stands once, in the band under the header; the header line says how
    // many rows and steps the pipeline took. That is the decision `lib/view.ts` states,
    // and the row the same figure carries proves it.
    expect(nuPreviewOf(item)).toContain("2 rows");
    expect(nuPreviewOf(item)).not.toContain("vcs-log");
  });

  test("a refusal says the run did not happen, and not why", () => {
    const refusal = {
      status: "failed",
      kind: "nothing",
      steps: 0,
      rows: 0,
      shown: 0,
      head: [],
      cells: [],
      text: "",
      commands: ["where"],
      snippet: "ls",
      stages: [],
      error: 'there is no command named "ls" in this environment',
    };
    const line = nuPreviewOf({
      ...item,
      status: "error" as const,
      details: refusal,
    });
    // The reason stands once, on the red card the band draws under the
    // snippet. This line carries only the word the figure gives for the run.
    expect(line).toBe(NU_REFUSAL_NOTE);
    expect(line).not.toContain("no command named");
    expect(nuViewOf(refusal)?.error).toContain("no command named");
    expect(nuViewOf(refusal)?.status).toBe("failed");
  });
});

describe("a running pipeline, arriving a stage at a time", () => {
  const ctx = { tools: [], executeCommand: async () => ({ content: [] }) };

  async function updates(snippet: string) {
    const seen: {
      stage: string;
      values: string[][];
      rows: number;
    }[] = [];
    const partials: unknown[] = [];
    const result = await nuTool.execute(
      "figure-test",
      { snippet },
      undefined,
      ((partial: any) => {
        partials.push(partial.details);
        seen.push({
          stage: partial.details.stages.at(-1)?.text ?? "",
          values: partial.details.cells,
          rows: partial.details.rows,
        });
      }) as any,
      ctx as any,
    );
    return { seen, partials, result };
  }

  test("each finished stage hands its answer up, named", async () => {
    const { seen } = await updates("[3 1 2] | sort | first");
    expect(seen.length).toBe(3);
    expect(seen.map((one) => one.stage)).toEqual(["[3 1 2]", "sort", "first"]);
    expect(seen[0].rows).toBe(3);
    // Cells are what a grid draws: words. A number is printed as one.
    expect(seen[0].values).toEqual([["3"], ["1"], ["2"]]);
    expect(seen[2].values).toEqual([]);
  });

  test("and every update carries the whole ledger, so the band draws it whole", async () => {
    const { partials } = await updates("[3 1 2] | sort | first");
    const depths = partials.map((details: any) => details.stages.length);
    expect(depths).toEqual([1, 2, 3]);
    const ledger = nuViewOf(partials[1])?.stages ?? [];
    expect(ledger.map((stage) => stage.text)).toEqual(["[3 1 2]", "sort"]);
    expect(ledger[0].kind).toBe("list");
    expect(ledger[0].rows).toBe(3);
    expect(ledger[1].steps).toBeGreaterThan(ledger[0].steps);
  });

  test("an answer that ran to its end leaves the ledger to the snippet card", async () => {
    const { result } = await updates("[3 1 2] | sort");
    expect(nuViewOf(result.details)?.stages).toEqual([]);
  });

  test("a snippet that stops short keeps the stages it reached", async () => {
    const { result } = await updates("[3 1 2] | get nope");
    const view = nuViewOf(result.details);
    expect(view?.status).toBe("failed");
    const reached = view?.stages ?? [];
    expect(reached.map((stage) => stage.text)).toEqual(["[3 1 2]"]);
  });

  test("and the final answer carries the same figure the last update did", async () => {
    const { result } = await updates("[3 1 2] | sort");
    expect(nuViewOf(result.details)?.cells).toEqual([["1"], ["2"], ["3"]]);
    expect(nuViewOf(result.details)?.status).toBe("ok");
  });

  test("a value that is nothing says so rather than drawing an empty grid", async () => {
    const { result } = await updates("[]");
    expect(nuViewOf(result.details)?.status).toBe("empty");
    expect(nuViewOf(result.details)?.cells).toEqual([]);
    expect(
      String((result.content[0] as { text?: string })?.text ?? ""),
    ).toContain("answered with nothing");
  });

  test("JSON text with escaped quotes still parses, through `from json`", async () => {
    const { result } = await updates(
      String.raw`"[{\"n\":1},{\"n\":2}]" | from json`,
    );
    const view = nuViewOf(result.details);
    expect(view?.status).toBe("ok");
    expect(view?.head).toEqual(["n"]);
    expect(view?.cells).toEqual([["1"], ["2"]]);
  });
});

describe("the language a page of answer words is written in", () => {
  const ctx = { tools: [], executeCommand: async () => ({ content: [] }) };
  const ran = (snippet: string) =>
    nuTool.execute(
      "language-test",
      { snippet },
      undefined,
      undefined,
      ctx as any,
    );

  test("the file a snippet read names the words it answers with", async () => {
    const folder = `${FAKE_TMP}/nu-figure`;
    fakeDisk.hold(`${folder}/widget.rs`, "fn main() {\n  let n = 1;\n}\n");
    const result = await ran(`open "${folder}/widget.rs"`);
    expect(nuViewOf(result.details)?.source).toBe("rust");
  });

  test("words that came from no file name no language", async () => {
    const result = await ran("34 | into string");
    const view = nuViewOf(result.details);
    expect(view?.text).toBe("34");
    expect(view?.source).toBe("");
  });

  test("a figure with no page of words names no language either", async () => {
    const result = await ran("[3 1 2] | sort");
    expect(nuViewOf(result.details)?.source).toBe("");
  });
});
