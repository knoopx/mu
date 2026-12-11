// The language the interpreter runs: pipelines, values, `let`, `def`, closures,
// and the bounds. Every command here is one the test hands in, because there are
// no built-ins to borrow.
import { describe, expect, test } from "vitest";

import { commandsForSnippet, sourceOf } from "../commands/environment";
import { runScript } from "./eval";
import { parseNu } from "./grammar";
import { ProgramMissingError } from "../../../../utils/runProgram";
import {
  type ProgramAnswer,
  type ProgramAsked,
  type ProgramStarter,
} from "./program";
import type { NuCommand } from "../commands/api";
import {
  fieldOf,
  isClosure,
  isRecord,
  listOf,
  plainOf,
  recordOf,
  rowsOf,
  type NuValue,
} from "./values";

// Commands the tests stand in where a real environment would have its own.
const probe: readonly NuCommand[] = [
  {
    name: "probe-table",
    summary: "a two-row fixture",
    run: () =>
      listOf([
        recordOf([
          ["name", "app.tsx"],
          ["size", 12],
        ]),
        recordOf([
          ["name", "README.md"],
          ["size", 4],
        ]),
      ]),
  },
  {
    name: "probe-count",
    summary: "how many rows arrived",
    run: (call) =>
      Array.isArray(plainOf(call.input))
        ? (plainOf(call.input) as unknown[]).length
        : 1,
  },
  {
    name: "probe-keep",
    summary: "keep the rows a closure keeps",
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure)) throw new Error("probe-keep wants a closure");
      const kept: NuValue[] = [];
      for (const row of rowsOf(call.input))
        if (Boolean(await closure.call([row, 0]))) kept.push(row);
      return listOf(kept);
    },
  },
  {
    name: "probe-names",
    summary: "the name column of every row",
    run: (call) =>
      listOf(
        rowsOf(call.input)
          .filter(isRecord)
          .map((row) => fieldOf(row, "name") ?? ""),
      ),
  },
  {
    name: "probe-nothing",
    summary: "answers nothing at all",
    run: () => null,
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

describe("pipelines", () => {
  test("a stage's input is the last stage's value", async () => {
    expect((await run("probe-table | probe-count")).value).toBe(2);
  });

  test("a middle stage that is not a built-in stops the pipeline", async () => {
    const error = await run("probe-table | blurp | probe-count").catch(
      (cause: unknown) => cause,
    );
    expect(String(error)).toContain("no command named");
  });

  test("the whole snippet's answer is its last value", async () => {
    expect((await run("probe-table | probe-names | probe-count")).value).toBe(
      2,
    );
  });
});

describe("values", () => {
  test("lists, records and ranges are values", async () => {
    expect((await run("[1 2 3] | probe-count")).value).toBe(3);
    expect((await run("1..4 | probe-count")).value).toBe(4);
    expect((await run("{a: 1, b: 2} | probe-count")).value).toBe(1);
  });

  test("a range counts inclusively, and `..<` does not", async () => {
    expect((await run("1..4 | probe-count")).value).toBe(4);
    expect((await run("1..<4 | probe-count")).value).toBe(3);
  });

  test("file sizes and durations carry their unit", async () => {
    expect((await run("1mb + 1kb | probe-count")).value).toBe(1);
    const { tree } = await parseNu("1mb");
    const { value } = await runScript(tree, {
      commands: commandsForSnippet(),
      maxSteps: 99,
      maxItems: 9,
    });
    expect(value).toBe(1_000_000);
  });

  test("a closure runs over every row a command hands it", async () => {
    const { tree } = await parseNu(
      "probe-table | probe-keep { |row| $row.size > 8 } | probe-count",
    );
    const { value } = await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    expect(value).toBe(1);
  });

  test("let binds a name for the rest of the snippet", async () => {
    expect((await run("let n = 6; $n + 1")).value).toBe(7);
    expect((await run("let xs = [1 2 3]; $xs | probe-count")).value).toBe(3);
  });

  test("a table literal is a list of records", async () => {
    const { tree } = await parseNu("[[n, v]; [a, 1] [b, 2]] | probe-column");
    const { value } = await runScript(tree, {
      // The table's columns are `n` and `v`; `probe-column` reads `v` out of each
      // row, which only works if the rows arrived as records.
      commands: commandsForSnippet([
        sourceOf([
          ...probe,
          {
            name: "probe-column",
            summary: "one column of the rows",
            run: (call) =>
              listOf(
                rowsOf(call.input)
                  .filter(isRecord)
                  .map((row) => fieldOf(row, "v") ?? ""),
              ),
          },
        ]),
      ]),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    expect(plainOf(value)).toEqual([1, 2]);
  });

  test("a cell path walks a record", async () => {
    expect((await run("let r = {a: {b: 5}}; $r.a.b")).value).toBe(5);
  });
});

describe("a row condition joined by a boolean word", () => {
  // Nushell reads a `where` condition as one math expression with `$it` bound to the
  // row, and `and`, `or` and `xor` are operators of it at the rank it ranks them: `and`
  // binds tighter than `xor`, and `xor` tighter than `or`. The grammar hangs a chain
  // flat with each condition a node of its own, so the rank is read from the words
  // between them — a chain read as one comparison would weigh a condition against a
  // condition.
  //
  // The probe set carries no `where` of its own, so this suite stands one in: it hands
  // the closure back to `probe-keep`, which asks every row and keeps the true ones.
  const rows: readonly NuCommand[] = [
    {
      name: "where",
      summary: "keep the rows a closure keeps",
      params: [
        { name: "condition", type: "closure", required: true, description: "" },
      ],
      run: async (call) => {
        const closure = call.closure();
        if (!isClosure(closure)) throw new Error("where wants a closure");
        const kept: NuValue[] = [];
        for (const row of rowsOf(call.input))
          if (Boolean(await closure.call([row, 0]))) kept.push(row);
        return listOf(kept);
      },
    },
    ...probe,
  ];
  const rowsSource = sourceOf(rows);

  const names = async (condition: string): Promise<unknown[]> => {
    const { tree } = await parseNu(
      `probe-table | where ${condition} | probe-names`,
    );
    const { value } = await runScript(tree, {
      commands: commandsForSnippet([rowsSource]),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    return plainOf(value) as unknown[];
  };

  test("two conditions joined by `or` keep the rows either one keeps", async () => {
    expect(await names('name =~ "app" or name =~ "README"')).toEqual([
      "app.tsx",
      "README.md",
    ]);
  });

  test("three conditions joined by `or` keep the rows any one of them keeps", async () => {
    expect(
      await names('name =~ "app" or name =~ "READ" or name =~ ".md"'),
    ).toEqual(["app.tsx", "README.md"]);
  });

  test("a word of one rank binds to its left", async () => {
    // Written as `((READ or a) or zzz)`: the rows either name matches stand.
    expect(
      await names('name =~ "READ" or name =~ "a" or name =~ "zzz"'),
    ).toEqual(["app.tsx", "README.md"]);
  });

  test("`and` keeps only the rows both sides keep", async () => {
    expect(await names('name =~ ".tsx" and size > 8')).toEqual(["app.tsx"]);
  });

  test("`and` binds tighter than `or`", async () => {
    // `name =~ "READ" or (name =~ "tsx" and size < 8)`: the small row that is read,
    // and nothing else — `app.tsx` matches the name but is not small.
    expect(await names('name =~ "READ" or name =~ "tsx" and size < 8')).toEqual(
      ["README.md"],
    );
  });

  test("`or` binds looser than `and`, on either side of it", async () => {
    // `(name =~ "app" and size > 8) or name =~ "zzz"`: the row both halves hold.
    expect(await names('name =~ "app" and size > 8 or name =~ "zzz"')).toEqual([
      "app.tsx",
    ]);
  });

  test("`xor` ranks between `and` and `or`, and keeps one side alone", async () => {
    // `size > 8 xor name =~ "README"` — one row each way, so both are kept.
    expect(await names('size > 8 xor name =~ "README"')).toEqual([
      "app.tsx",
      "README.md",
    ]);
    // `and` ranks tighter, so this is `(size > 8) xor ((size < 8) and name =~ "READ")`:
    // the big row answers true on its own, and the small one is kept by the half that
    // holds it — every row here is kept, which is what the ranks put together.
    expect(await names('size > 8 xor size < 8 and name =~ "READ"')).toEqual([
      "app.tsx",
      "README.md",
    ]);
    // A row that answers the same way on both sides is kept by neither.
    expect(await names('size > 8 xor size > 4 and name =~ "READ"')).toEqual([
      "app.tsx",
    ]);
  });

  test("a row is also `$it`, on either side of the join", async () => {
    expect(await names('$it.size > 8 or $it.name =~ "README"')).toEqual([
      "app.tsx",
      "README.md",
    ]);
  });
});

describe("a flag that takes no value", () => {
  // A command's stated parameters say which flags are switches. `open x.json --raw`
  // and `search --limit 4` are the same shape in the tree, and only the command knows
  // which flag is which — so the word after a switch is an argument, and the word
  // after a value-flag is its value.
  const flags: readonly NuCommand[] = [
    {
      name: "probe-flags",
      summary: "answers the flags and words it was handed",
      params: [
        {
          name: "raw",
          type: "bool",
          required: false,
          description: "a switch",
          short: "r",
        },
        { name: "limit", type: "int", required: false, description: "a value" },
      ],
      run: (call) =>
        JSON.stringify({
          flags: Object.fromEntries(call.flags),
          words: call.positional,
        }),
    },
  ];

  const asked = async (snippet: string): Promise<Record<string, unknown>> => {
    const { tree } = await parseNu(snippet);
    const { value } = await runScript(tree, {
      commands: commandsForSnippet([sourceOf(flags)]),
      maxSteps: 20_000,
      maxItems: 2_000,
    });
    return JSON.parse(String(value)) as Record<string, unknown>;
  };

  test("a switch stands on its own, and the word after it is an argument", async () => {
    expect(await asked("probe-flags --raw x.json")).toEqual({
      flags: { raw: true },
      words: ["x.json"],
    });
  });

  test("the one-letter spelling of a switch stands on its own too", async () => {
    expect(await asked("probe-flags -r x.json")).toEqual({
      flags: { r: true },
      words: ["x.json"],
    });
  });

  test("a flag that states a value takes the word after it", async () => {
    expect(await asked("probe-flags --limit 4")).toEqual({
      flags: { limit: 4 },
      words: [],
    });
  });

  test("a flag written with = carries the value inside it", async () => {
    expect(await asked("probe-flags --limit=4")).toEqual({
      flags: { limit: 4 },
      words: [],
    });
  });

  test("a value written with = keeps its own spaces", async () => {
    expect(await asked('probe-flags --nope="two words"')).toEqual({
      flags: { nope: "two words" },
      words: [],
    });
  });

  test("a flag written with = still leaves an argument after it", async () => {
    expect(await asked("probe-flags --limit=4 x.json")).toEqual({
      flags: { limit: 4 },
      words: ["x.json"],
    });
  });

  test("a switch written with = answers true or false", async () => {
    expect(await asked("probe-flags --raw=true")).toEqual({
      flags: { raw: true },
      words: [],
    });
    expect(await asked("probe-flags --raw=false")).toEqual({
      flags: { raw: false },
      words: [],
    });
  });

  test("a switch written with any other value is refused", async () => {
    const failure = await asked("probe-flags --raw=4").then(
      () => "it ran",
      (cause: unknown) => String(cause),
    );
    expect(failure).toContain("--raw takes no value");
  });

  test("a one-letter switch refuses the same way", async () => {
    const failure = await asked("probe-flags -r=4").then(
      () => "it ran",
      (cause: unknown) => String(cause),
    );
    expect(failure).toContain("-r takes no value");
  });

  test("a flag the command never stated keeps the older rule", async () => {
    expect(await asked("probe-flags --nope x")).toEqual({
      flags: { nope: "x" },
      words: [],
    });
  });
});

describe("what the interpreter refuses", () => {
  test("a plain string keeps its brackets; the dollar runs them", async () => {
    expect((await run('let who = "nu"; "hi ($who)"')).value).toBe("hi ($who)");
    expect((await run('let who = "nu"; $"hi ($who)"')).value).toBe("hi nu");
  });

  test("a keyword the grammar knows is refused as the name it is not", async () => {
    const error = await run("overlay use spam").catch(
      (cause: unknown) => cause,
    );
    expect(String(error)).toContain("no command named");
  });

  test("a huge range is refused rather than built", async () => {
    const { tree } = await parseNu("1..100000 | probe-count");
    const failure = await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 20_000,
      maxItems: 100,
    }).then(
      () => "it ran, and built the range",
      (cause: unknown) => String(cause),
    );
    expect(failure).toContain("row cap");
  });

  test("a long pipeline stops at the step cap", async () => {
    const { tree } = await parseNu(
      "[1 2 3] | probe-count; [4 5 6] | probe-count; [7] | probe-count",
    );
    const failure = await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 12,
      maxItems: 2_000,
    }).then(
      () => "it ran past the cap",
      (cause: unknown) => String(cause),
    );
    expect(failure).toContain("steps");
  });
});

describe("a caret call starts a program", () => {
  // The runner is stood in, so these cases prove the words a snippet hands a
  // program and what it hands back, rather than what one machine holds on PATH.
  const asked: ProgramAsked[] = [];

  const runner: ProgramStarter = async (call) => {
    asked.push(call);
    if (call.command === "broken")
      return { stdout: "", stderr: "two findings", code: 2 };
    if (call.command === "gone") throw new ProgramMissingError("gone");
    const answer: ProgramAnswer = {
      stdout: `${call.command} ${call.args.join(" ")}\n`,
      stderr: "",
      code: 0,
    };
    return answer;
  };

  const ran = async (snippet: string) => {
    asked.length = 0;
    const { tree } = await parseNu(snippet);
    const { value } = await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 20_000,
      maxItems: 2_000,
      startProgram: runner,
    });
    return { value, call: asked[0] };
  };

  const refused = async (snippet: string): Promise<string> =>
    String(
      await ran(snippet).catch(
        (cause: unknown) =>
          `${cause instanceof Error ? cause.message : String(cause)} ${
            (cause as { hint?: string })?.hint ?? ""
          }`,
      ),
    );

  test("the caret names the program, and every word after it is an argument", async () => {
    const { value, call } = await ran("^bun run typecheck");
    expect(call.command).toBe("bun");
    expect(call.args).toEqual(["run", "typecheck"]);
    expect(value).toBe("bun run typecheck\n");
  });

  test("the caret never asks for a command of this environment", async () => {
    const { call } = await ran("^probe-table");
    expect(call.command).toBe("probe-table");
  });

  test("the stage before the caret is written to stdin as words", async () => {
    expect((await ran('"hello" | ^cat')).call.stdin).toBe("hello");
    expect((await ran("[1 2] | ^cat")).call.stdin).toBe("1\n2");
    expect((await ran("{a: 1} | ^cat")).call.stdin).toBe('{"a":1}');
  });

  test("a value reaches the program as one word, spaces and all", async () => {
    const { call } = await ran('let n = "two words"; ^echo $n "one two"');
    expect(call.args).toEqual(["two words", "one two"]);
  });

  test("a flag is the program word, not a flag of this environment", async () => {
    const { call } = await ran("^ls -la --color");
    expect(call.args).toEqual(["-la", "--color"]);
  });

  test("a program that came back non-zero is a refusal carrying its words", async () => {
    const error = await refused("^broken");
    expect(error).toContain("exited with code 2");
    expect(error).toContain("two findings");
  });

  test("a program nobody holds is refused by name", async () => {
    expect(await refused("^gone")).toContain("is not on PATH");
  });
});

// The grammar reads `&&` and `||` as words of the command they stand after, so a
// snippet that says two things on one line arrives as one command holding the
// breaker among its arguments. These cases are the snippet from the window:
// `^kill 2099243 && ^tela render …`, which handed `kill` every word of the line
// after it.
describe("a breaker between two commands", () => {
  const asked: ProgramAsked[] = [];

  const runner: ProgramStarter = async (call) => {
    asked.push(call);
    if (call.command === "silent") return { stdout: "", stderr: "", code: 0 };
    const answer: ProgramAnswer = {
      stdout: `${call.command} ${call.args.join(" ")}\n`,
      stderr: "",
      code: 0,
    };
    return answer;
  };

  const ran = async (snippet: string) => {
    asked.length = 0;
    const { tree } = await parseNu(snippet);
    const { value } = await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 20_000,
      maxItems: 2_000,
      startProgram: runner,
    });
    return { value, calls: [...asked] };
  };

  const refused = async (snippet: string): Promise<string> =>
    String(
      await ran(snippet).catch(
        (cause: unknown) =>
          `${cause instanceof Error ? cause.message : String(cause)} ${
            (cause as { hint?: string })?.hint ?? ""
          }`,
      ),
    );

  test("&& starts the second program instead of feeding it to the first", async () => {
    const { calls } = await ran("^kill 2099243 && ^tela render --frames 1");
    expect(calls.map((call) => call.command)).toEqual(["kill", "tela"]);
    expect(calls[0]?.args).toEqual(["2099243"]);
    expect(calls[1]?.args).toEqual(["render", "--frames", "1"]);
  });

  test("the breaker is not a word handed to a program", async () => {
    const { calls } = await ran("^echo one && ^echo two");
    expect(calls[0]?.args).toEqual(["one"]);
    expect(calls[1]?.args).toEqual(["two"]);
  });

  test("&& runs the far side only when the near side answered", async () => {
    const { calls, value } = await ran("^silent && ^echo two");
    expect(calls.map((call) => call.command)).toEqual(["silent", "echo"]);
    expect(value).toBe("echo two\n");

    asked.length = 0;
    const { tree } = await parseNu("probe-nothing && ^echo two");
    const skipped = await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 20_000,
      maxItems: 2_000,
      startProgram: runner,
    });
    expect(asked.length).toBe(0);
    expect(skipped.value).toBeNull();
  });

  test("|| runs the far side only when the near side answered nothing", async () => {
    const { calls } = await ran("^echo one || ^echo two");
    expect(calls.map((call) => call.command)).toEqual(["echo"]);
    expect(calls[0]?.args).toEqual(["one"]);

    asked.length = 0;
    const { tree } = await parseNu("probe-nothing || ^echo two");
    const taken = await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 20_000,
      maxItems: 2_000,
      startProgram: runner,
    });
    expect(asked.map((call) => call.command)).toEqual(["echo"]);
    expect(taken.value).toBe("echo two\n");
  });

  test("a breaker holds its own caret on the far side", async () => {
    const { calls } = await ran("^echo one && ^echo two");
    expect(calls.map((call) => call.command)).toEqual(["echo", "echo"]);

    // A far side with no caret is a command of this environment, not a program.
    asked.length = 0;
    const { tree } = await parseNu("^echo one && probe-count");
    await runScript(tree, {
      commands: commandsForSnippet([probeSource]),
      maxSteps: 20_000,
      maxItems: 2_000,
      startProgram: runner,
    });
    expect(asked.map((call) => call.command)).toEqual(["echo"]);
  });

  test("a breaker with no command after it is refused by its own name", async () => {
    expect(await refused("^echo one &&")).toContain("states no command");
  });

  test("a quoted breaker is a word of the program, not a breaker", async () => {
    const { calls } = await ran('^echo "a && b"');
    expect(calls[0]?.args).toEqual(["a && b"]);
  });

  test("a semicolon runs both commands, and the last one answers", async () => {
    const { calls, value } = await ran("^echo one; ^echo two");
    expect(calls.map((call) => call.command)).toEqual(["echo", "echo"]);
    expect(value).toBe("echo two\n");
  });
});
