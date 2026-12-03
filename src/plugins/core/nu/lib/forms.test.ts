// The forms the interpreter runs: a string that runs a pipeline, a bracketed
// value, if, try, match, mut and the loops, and the operators that reach past
// numbers. The commands a snippet can name are the ones the test hands it.
import { describe, expect, test } from "vitest";

import { commandsForSnippet, sourceOf } from "../commands/environment";
import type { NuCommand } from "../commands/api";
import { isClosure, listOf, plainOf, rowsOf, type NuValue } from "./values";
import { runScript } from "./eval";
import { parseNu } from "./grammar";

// Three stand-ins for what a real environment brings: a count of the rows
// that arrived, and a walk over them with the closure it was handed.
const probe: readonly NuCommand[] = [
  {
    name: "count",
    summary: "how many rows arrived",
    run: (call) =>
      Array.isArray(plainOf(call.input))
        ? (plainOf(call.input) as unknown[]).length
        : 1,
  },
  {
    name: "walk",
    summary: "the answer of a closure over every row",
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new Error("walk wants a closure");
      const seen: NuValue[] = [];
      for (const row of rowsOf(call.input))
        seen.push(await closure.call([row, 0]));
      return listOf(seen);
    },
  },
];

const probeSource = sourceOf(probe);

async function run(snippet: string) {
  const { tree } = await parseNu(snippet);
  return await runScript(tree, {
    commands: commandsForSnippet([probeSource]),
    maxSteps: 20_000,
    maxItems: 2_000,
  });
}

describe("a string that runs a pipeline", () => {
  test("the dollar-spelled string runs what its brackets hold", async () => {
    expect((await run(String.raw`$"total: (1 + 2)"`)).value).toBe("total: 3");
  });

  test("a bracket reads a name the snippet bound", async () => {
    expect((await run(String.raw`let who = "nu"; $"hi ($who)"`)).value).toBe(
      "hi nu",
    );
  });

  test("a bracket holds a whole pipeline", async () => {
    // `count` is the command this file hands the snippet; `length` is not one of
  // the two stand-ins it registers.
  expect((await run(String.raw`$"rows: ([1 2 3] | count)"`)).value).toBe(
      "rows: 3",
    );
  });

  test("a backslash keeps a bracket as text", async () => {
    expect((await run(String.raw`$"cost \$"`)).value).toBe("cost $");
  });

  test("a plain string keeps its brackets as text", async () => {
    expect((await run(String.raw`let who = "nu"; "hi ($who)"`)).value).toBe(
      "hi ($who)",
    );
  });
});

describe("a bracket around a value", () => {
  test("a bracket stands where a value stands", async () => {
    expect((await run("(1 + 2)")).value).toBe(3);
  });

  test("a bracket binds a name", async () => {
    expect((await run("let a = (2 * 3); $a")).value).toBe(6);
  });

  test("a bracket holds a pipeline", async () => {
    expect((await run("([1 2 3] | count)")).value).toBe(3);
  });
});

describe("if, try, and match", () => {
  test("if weighs a condition and runs one branch", async () => {
    expect((await run(String.raw`if 3 > 2 { "big" }`)).value).toBe("big");
  });

  test("if reads the else branch apart", async () => {
    expect(
      (await run(String.raw`if 1 > 2 { "big" } else { "small" }`)).value,
    ).toBe("small");
  });

  test("try runs its block, and holds what fails", async () => {
    expect((await run("try { 1 + 1 } catch { 0 }")).value).toBe(2);
    expect((await run("try { $nothere } catch { 0 }")).value).toBe(0);
  });

  test("a catch closure reads the failure it was handed", async () => {
    const { value } = await run(
      "try { $nothere } catch { |problem| $problem.msg }",
    );
    expect(String(value)).toContain("nothere");
  });

  test("match weighs a value against each arm", async () => {
    expect(
      (await run(String.raw`match 2 { 1 => "one", 2 => "two" }`)).value,
    ).toBe("two");
  });

  test("a match arm names what it caught", async () => {
    expect((await run("match 7 { $n => ($n + 1) }")).value).toBe(8);
  });

  test("a bare match arm holds what the others let go", async () => {
    expect(
      (await run(String.raw`match 9 { 1 => "one", _ => "other" }`)).value,
    ).toBe("other");
  });
});

describe("mut and the loops", () => {
  test("mut binds a name a later stage writes again", async () => {
    expect((await run("mut n = 1; $n += 4; $n")).value).toBe(5);
    expect((await run("mut n = 5; $n -= 2; $n")).value).toBe(3);
  });

  test("an assignment writes the path it names", async () => {
    expect((await run("let a = {b: 1}; $a.b = 9; $a.b")).value).toBe(9);
  });

  test("for walks a list", async () => {
    expect(
      (await run("mut total = 0; for i in [1 2 3] { $total += $i }; $total"))
        .value,
    ).toBe(6);
  });

  test("while runs until its condition stops holding", async () => {
    expect((await run("mut i = 0; while $i < 5 { $i += 1 }; $i")).value).toBe(
      5,
    );
  });

  test("loop runs until a break ends it", async () => {
    expect(
      (await run("mut n = 0; loop { $n += 1; if $n > 2 { break } }; $n")).value,
    ).toBe(3);
  });

  test("continue starts the next turn", async () => {
    expect(
      (
        await run(
          "mut n = 0; mut hits = 0; loop { $n += 1; if $n < 3 { continue }; $hits += 1; if $n >= 5 { break } }; $hits",
        )
      ).value,
    ).toBe(3);
  });
});

describe("operators that reach past numbers", () => {
  test("text joins and a list takes what it is handed", async () => {
    expect((await run(String.raw`"a" + "b"`)).value).toBe("ab");
    expect(plainOf((await run("[1 2] + [3]")).value)).toEqual([1, 2, 3]);
  });

  test("text and rows repeat by a count", async () => {
    expect((await run(String.raw`"ab" * 3`)).value).toBe("ababab");
    expect(plainOf((await run("[1 2] * 2")).value)).toEqual([1, 2, 1, 2]);
  });

  test("text weighs an order", async () => {
    expect((await run(String.raw`"b" > "a"`)).value).toBe(true);
    expect((await run(String.raw`"apple" < "banana"`)).value).toBe(true);
  });

  test("like weighs a glob", async () => {
    expect((await run(String.raw`"app.tsx" like "app*"`)).value).toBe(true);
    expect((await run(String.raw`"app.tsx" like "?pp.tsx"`)).value).toBe(true);
    expect((await run(String.raw`"app.tsx" not-like "b*"`)).value).toBe(true);
  });

  test("a range counts by a step, and backwards", async () => {
    expect((await run("1..2..9 | count")).value).toBe(5);
    expect(plainOf((await run("3..1")).value)).toEqual([3, 2, 1]);
  });
});

describe("rows, paths, and the input of a block", () => {
  test("a spread empties a list into the one being written", async () => {
    expect((await run("let a = [1 2]; [...$a 3] | count")).value).toBe(3);
  });

  test("a cell path walks rows and columns", async () => {
    expect((await run("let a = {b: [{c: 1}]}; $a.b.0.c")).value).toBe(1);
  });

  test("the row a block was handed is its input", async () => {
    expect(plainOf((await run("[1 2 3] | walk { $in * 2 }")).value)).toEqual([
      2, 4, 6,
    ]);
  });
});

describe("a definition of the parameters it states", () => {
  test("a parameter takes the argument in its place", async () => {
    expect((await run("def twice [n] { $n * 2 }; twice 4")).value).toBe(8);
  });

  test("a body runs every statement its block holds", async () => {
    expect((await run("def two [] { let a = 2; $a }; two")).value).toBe(2);
  });

  test("a name the body binds stays inside the definition", async () => {
    await expect(run("def leak [] { let a = 2; $a }; leak; $a")).rejects.toThrow(
      "there is no name",
    );
  });

  test("a parameter is not left behind in the snippet's own names", async () => {
    await expect(run("def twice [n] { $n * 2 }; twice 4; $n")).rejects.toThrow(
      "there is no name",
    );
  });

  test("a definition reaches itself through its own name", async () => {
    const snippet =
      "def down [n] { if $n == 0 { 0 } else { $n + (down ($n - 1)) } }; down 4";
    expect((await run(snippet)).value).toBe(10);
  });

  test("a block handed to a command runs every statement it holds", async () => {
    const rows = (await run("[3 1 2] | walk { |n| let m = ($n * 2); $m }")).value;
    expect(plainOf(rows)).toEqual([6, 2, 4]);
  });

  test("a parameter carries a default", async () => {
    expect(
      (await run(String.raw`def greet [name = "you"] { $"hi ($name)" }; greet`))
        .value,
    ).toBe("hi you");
  });

  test("a rest parameter gathers what the named ones let go", async () => {
    expect(
      (await run("def rest [a, ...more] { $more | count }; rest 1 2 3")).value,
    ).toBe(2);
  });

  test("a stated type is read and let through", async () => {
    expect((await run("def typed [n: int] { $n + 1 }; typed 2")).value).toBe(3);
  });
});
