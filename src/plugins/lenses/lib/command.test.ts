import { describe, expect, test } from "bun:test";

import { warmRuntime } from "../../core/lib/languages/runtime";
import {
  commandShapeOf,
  commandWordsOf,
  endsWithOf,
  lexicalShapeOf,
  lastStageOf,
  programsIn,
  runsOf,
} from "../../core/lib/lenses/command";

describe("a command read by the bash grammar", () => {
  test("a pipeline names every stage, and a quoted pattern stays one word", async () => {
    await warmRuntime(["bash"]);
    const shape = commandShapeOf("cd /tmp && rg -n 'foo|bar' src/ | head -20");

    expect(shape.parsed).toBe(true);

    expect(programsIn(shape)).toEqual(["rg", "head"]);
    const rg = shape.stages[0];
    expect(rg?.sub).toBe("");

    expect(rg?.args).toContain("'foo|bar'");
  });

  test("the last stage is the one that printed the answer", async () => {
    await warmRuntime(["bash"]);
    const shape = commandShapeOf(
      "jj log --limit 10 2>/dev/null || git log --oneline -10",
    );

    expect(lastStageOf(shape)?.program).toBe("git");
    expect(commandWordsOf(shape)).toContain("git log");
    expect(endsWithOf(shape, "git")).toBe(true);
  });

  test("a substitution and a loop body are still commands", async () => {
    await warmRuntime(["bash"]);

    expect(
      programsIn(
        commandShapeOf('SNAP=$(ls -d ~/.cache/*/ | head -1); du -sh "$SNAP"'),
      ),
    ).toEqual(["ls", "head", "du"]);
    expect(
      programsIn(commandShapeOf('for f in *.ts; do wc -l "$f"; done')),
    ).toEqual(["wc"]);
  });
});

describe("a command skimmed without the grammar", () => {
  test("the split keeps quotes, skips comments and heredoc bodies, and names the jobs", () => {
    const shape = lexicalShapeOf(
      [
        "# list the tests",
        "cat > serve-config.json <<'EOF'",
        '{ "models": { "a": {} } }',
        "EOF",
        "bun vitest run 2>&1 | tail -25",
      ].join("\n"),
    );

    expect(shape.parsed).toBe(false);
    expect(programsIn(shape)).toEqual(["cat", "bun", "tail"]);
    expect(commandWordsOf(shape)).toContain("bun vitest");
  });

  test("an environment prefix names the program after it, not the variable", () => {
    const shape = lexicalShapeOf(
      "LIBRARY_PATH=/nix/store/x/lib cargo test --workspace",
    );
    expect(programsIn(shape)).toEqual(["cargo"]);
    expect(runsOf(shape, "cargo")).toBe(true);
  });

  test("a quoted pattern with a pipe inside it does not cut the chunk", () => {
    const shape = lexicalShapeOf("grep -rn 'a|b' skills/");
    expect(programsIn(shape)).toEqual(["grep"]);
    expect(shape.stages[0]?.args).toEqual(["-rn", "a|b", "skills/"]);
  });

  test("a redirection is part of the command, not a second one", () => {
    const shape = lexicalShapeOf("bun vitest run 2>&1 | tail -25");
    expect(programsIn(shape)).toEqual(["bun", "tail"]);
  });
});
