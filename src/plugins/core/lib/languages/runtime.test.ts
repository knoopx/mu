// The shared parser runtime, asked to load the pipeline grammar.
//
// The interpreter and the guardrails engine parse a snippet through this one
// runtime, so the pair proven here is the wasm itself: the nushell grammar ships
// built by one tree-sitter cli and is loaded by the web-tree-sitter this runtime
// boots, and a mismatch is a load failure, not a wrong tree.
import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { grammarAssetOf } from "./grammar";
import { parseWithinBudget, parserFor } from "./runtime";

describe("the language runtime", () => {
  test("the pipeline grammar ships as an asset that stands on disk", () => {
    const asset = grammarAssetOf("nu");
    expect(typeof asset).toBe("string");
    expect(existsSync(String(asset))).toBe(true);
  });

  test("the runtime parses a pipeline with the resident grammar", async () => {
    const parser = await parserFor("nu");
    if (parser === null) throw new Error("the nu grammar did not load");
    const parsed = parseWithinBudget(
      parser,
      "^bun run test | lines | length",
      50,
    );
    expect(parsed.timedOut).toBe(false);
    // The root tree-sitter-nu answers with is `nu_script`: the grammar names the
    // whole of a pipeline under its own node rather than borrowing `source_file`
    // from the source grammars beside it.
    expect(parsed.tree?.rootNode.type).toBe("nu_script");
    expect(parsed.tree?.rootNode.hasError).toBe(false);
  });

  test("one parser answers twice, without a second load", async () => {
    const first = await parserFor("nu");
    const second = await parserFor("nu");
    expect(second).toBe(first);
  });
});
