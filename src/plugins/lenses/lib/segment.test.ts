import { describe, expect, test } from "bun:test";

import {
  commandWordsOf,
  harnessNoteOf,
  isRuleOfMarks,
  ruleLabelOf,
  segmentsOfText,
} from "./segment";

describe("where one command's answer stops and the next starts", () => {
  test("a named rule labels the run under it and keeps the run above separate", () => {
    const { segments } = segmentsOfText(
      [
        "total 4",
        "-rw-r--r-- 1 u g 12 sep 13 03:54 a.json",
        "=== bun vitest run ===",
        " Test Files  1 passed (1)",
        "      Tests  26 passed (26)",
      ].join("\n"),
    );

    expect(segments).toHaveLength(2);
    expect(segments[0]?.label).toBe("");
    expect(segments[0]?.lines).toEqual([
      "total 4",
      "-rw-r--r-- 1 u g 12 sep 13 03:54 a.json",
    ]);
    expect(segments[1]?.label).toBe("bun vitest run");
    expect(segments[1]?.lines[0]).toBe(" Test Files  1 passed (1)");
  });

  test("a line of marks with no name is a line of the answer, not a seam", () => {
    const { segments } = segmentsOfText("one\n------\ntwo");

    expect(segments).toHaveLength(1);
    expect(segments[0]?.lines).toEqual(["one", "------", "two"]);
  });

  test("a context search's own group separators do not cut it up", () => {
    const { segments } = segmentsOfText(
      [
        "src/plugins/core/lib/session/chatSession.ts-49-",
        "src/plugins/core/lib/session/chatSession.ts:51:  sessionFile(): string | undefined;",
        "--",
        "src/plugins/core/screens/Chat.tsx-549-   },",
        "--",
        "src/plugins/core/screens/Chat.tsx:550:  });",
      ].join("\n"),
    );

    expect(segments).toHaveLength(1);
    expect(segments[0]?.lines.filter((line) => line === "--")).toHaveLength(2);
  });

  test("the mark vocabulary, asked of a whole line", () => {
    expect(
      ["--", "---", "====", "~~~~", "####", "a -- b"].map(isRuleOfMarks),
    ).toEqual([true, true, true, true, true, false]);
    expect(
      ["-", "##", "--- a/x", "=== tests ===", "text"].map(isRuleOfMarks),
    ).toEqual([false, false, false, false, false]);
  });

  test("a hash rule cuts, a marks-only label does not, and a markdown heading does not", () => {
    expect(ruleLabelOf("##### pi-swarm")).toBe("pi-swarm");
    expect(ruleLabelOf("------")).toBe(null);
    expect(ruleLabelOf("========")).toBe(null);

    expect(ruleLabelOf("==== ===== ====")).toBe(null);

    expect(ruleLabelOf("# Notes")).toBe(null);
    expect(ruleLabelOf("--- a/file")).toBe(null);
  });

  test("a name set against the marks is the same rule", () => {
    const { segments } = segmentsOfText(
      [
        "9:          at: now,",
        "10:          reason: reason.value,",
        "===forget by===",
        '10:    const why = textField("reason", "Reason", "Reason", 3);',
      ].join("\n"),
    );

    expect(segments).toHaveLength(2);
    expect(segments[1]?.label).toBe("forget by");
    expect(segments[1]?.lines).toHaveLength(1);

    expect(ruleLabelOf("---GIT---")).toBe("GIT");
    expect(ruleLabelOf("===LINT===")).toBe("LINT");
    expect(ruleLabelOf("---settings refs---")).toBe("settings refs");
  });

  test("a tight name that is not a rule stays a line of the answer", () => {
    for (const line of [
      "**Recommended statement order for optimal streaming:**",
      "__pycache__",
      "--home-knoopx-Projects-gpuix-apps-mu--",
      "--[assistant]--",
      "==> text 1/2 <==",
      "a == b",
    ])
      expect(ruleLabelOf(line)).toBe(null);
  });

  test("a tight name on one side only is a printer's line, not a seam", () => {
    for (const line of [
      "~~~bash",
      "---Since 5.5.",
      "---@param path string",
      "~~~~^^^",
      "~~~~~~~~~~~~~~~~~~~~^^^",
      "---done",
    ])
      expect(ruleLabelOf(line)).toBe(null);
  });

  test("a label with no word in it is not a name", () => {
    for (const line of [
      "==== ===== ====",
      "====================================================================== */",
      "____ ______/ /_      ____ _________  ____",
      "-------------------|---------|----------|---------|",
    ])
      expect(ruleLabelOf(line)).toBe(null);
  });

  test("a rule the agent named with dashes is a rule, not a patch side", () => {
    expect(ruleLabelOf("--- wc")).toBe("wc");
    expect(ruleLabelOf("--- package.json ---")).toBe("package.json");
    expect(ruleLabelOf("--- registry ---")).toBe("registry");

    expect(ruleLabelOf("--- a/src/a.ts", "+++ b/src/a.ts")).toBe(null);

    expect(ruleLabelOf("--- b/src/a.ts")).toBe(null);
    expect(ruleLabelOf("--- /dev/null")).toBe(null);
  });

  test("a patch's two sides do not cut the patch in two", () => {
    const { segments } = segmentsOfText(
      [
        "--- a/src/a.ts",
        "+++ b/src/a.ts",
        "@@ -1,2 +1,2 @@",
        "-const y = 2;",
        "+const y = 3;",
      ].join("\n"),
    );
    expect(segments).toHaveLength(1);
    expect(segments[0]?.lines).toHaveLength(5);
  });

  test("a marker with nothing after it is an answer's own line, not a seam", () => {
    const { segments } = segmentsOfText("one\ntwo\n=== the run ===");
    expect(segments).toHaveLength(1);
    expect(segments[0]?.lines[segments[0].lines.length - 1]).toBe(
      "=== the run ===",
    );
  });

  test("a program's own blank lines stay inside its run", () => {
    const { segments } = segmentsOfText("one\n\n\ntwo");
    expect(segments).toHaveLength(1);
    expect(segments[0]?.lines).toEqual(["one", "", "", "two"]);
  });

  test("the harness's own note about a cut answer comes off the answer", () => {
    const { note, kept } = harnessNoteOf([
      "a",
      "b",
      "",
      "[Showing lines 512-2000 of 2000. Full output: /tmp/pi-bash-1.log]",
    ]);
    expect(note).toContain("Showing lines 512-2000 of 2000");
    expect(kept).toEqual(["a", "b"]);
  });

  test("a partial-line note is the same kind of note", () => {
    const { note, kept } = harnessNoteOf([
      "a",
      "",
      "[Showing last 49.99 KB of line 2000 (line is 1.2 MB). Full output: /tmp/x.log]",
    ]);
    expect(note).toContain("Showing last");
    expect(kept).toEqual(["a"]);
  });

  test("an answer that was not cut has no note", () => {
    const { note, kept } = harnessNoteOf(["a", "b"]);
    expect(note).toBe("");
    expect(kept).toEqual(["a", "b"]);
  });

  test("pi's sentence about a command that stopped comes off the answer", () => {
    const { status, kept } = harnessNoteOf([
      "a",
      "b",
      "",
      "Command exited with code 1",
    ]);
    expect(status).toBe("Command exited with code 1");
    expect(kept).toEqual(["a", "b"]);
  });

  test("every way pi closes a command that stopped is its own sentence", () => {
    for (const line of [
      "Command exited with code 137",
      "Command terminated without an exit code",
      "Command aborted",
      "Command timed out after 30 seconds",
    ]) {
      const { status, kept } = harnessNoteOf(["out", "", line]);
      expect(status).toBe(line);
      expect(kept).toEqual(["out"]);
    }
  });

  test("the note about a cut and the sentence about a stop come off in either order", () => {
    const { note, status, kept } = harnessNoteOf([
      "a",
      "",
      "[Showing lines 1-40 of 300. Full output: /tmp/pi-bash-2.log]",
      "",
      "Command exited with code 2",
    ]);
    expect(note).toContain("Showing lines 1-40");
    expect(status).toBe("Command exited with code 2");
    expect(kept).toEqual(["a"]);
  });

  test("a line the program printed is not pi's sentence about it", () => {
    const { status, kept } = harnessNoteOf([
      "note Command exited with code 1",
      "b",
    ]);
    expect(status).toBe("");
    expect(kept).toEqual(["note Command exited with code 1", "b"]);
  });

  test("the same two peels, read straight from a call's text", () => {
    const words = commandWordsOf("a\nb\n\nCommand exited with code 1");
    expect(words.status).toBe("Command exited with code 1");
    expect(words.text).toBe("a\nb");
  });
});
