import { describe, expect, test } from "bun:test";

import { bunProvider } from "./bunTest";

const RUN = [
  "bun test v1.4.4 (38afee6c8)",
  "",
  "payment.test.ts:",
  "(pass) charge > charges the saved card [0.04ms]",
  '14 |   test("retries a declined card", () => {',
  "15 |     attempts = 0;",
  "16 |     charge();",
  "17 |     const again = charge();",
  '18 |     expect(again).toBe("ok");',
  "19 |     expect(attempts).toBe(3);",
  "                          ^",
  "error: expect(received).toBe(expected)",
  "",
  "Expected: 3",
  "Received: 2",
  "",
  "      at <anonymous> (/tmp/lensdemo/payment.test.ts:19:22)",
  "(fail) charge > retries a declined card [0.16ms]",
  "(pass) an empty cart has no total [0.08ms]",
  "",
  " 2 pass",
  " 1 fail",
  " 5 expect() calls",
  "Ran 3 tests across 1 file. [4.00ms]",
].join("\n");

const SUMMARY_ONLY = [
  " 35 pass",
  " 0 fail",
  " 157 expect() calls",
  "Ran 35 tests across 4 files. [45.00ms]",
].join("\n");

const ARRAY_DIFF = [
  "bun test v1.4.4 (38afee6c8)",
  "",
  "src/fuzzy.test.ts:",
  "(pass) fuzzyMatch > an exact name beats a prefix of the same length [0.23ms]",
  "(pass) fuzzyMatch > a run of consecutive characters is worth more than the same letters scattered [0.01ms]",
  '54 |       "commit panel",',
  "55 |     ]);",
  "56 |   });",
  "57 | ",
  '58 |   test("the best find is first, and an empty query leaves the list as it was", () => {',
  '59 |     expect(fuzzyFilter(items, "comp", (item) => item)).toEqual([',
  "                                                            ^",
  "error: expect(received).toEqual(expected)",
  "",
  "  [",
  '    "composer panel",',
  '-   "changes panel",',
  '    "commit panel",',
  "  ]",
  "",
  "- Expected  - 1",
  "+ Received  + 0",
  "",
  "      at <anonymous> (/home/knoopx/Projects/gpuix-apps/mu/src/fuzzy.test.ts:59:56)",
  "(fail) fuzzyFilter > the best find is first, and an empty query leaves the list as it was [1.84ms]",
  "(pass) fuzzyFilter > a token nothing holds empties the list [0.05ms]",
  "",
  " 9 pass",
  " 1 fail",
  " 23 expect() calls",
  "Ran 10 tests across 1 file. [6.00ms]",
].join("\n");

const CUT_AND_LISTED = [
  "236 |     };",
  "237 | ",
  '238 |     const first = await readProduct({ barcode: "3017620422003", load });',
  '239 |     const second = await readProduct({ barcode: "3017620422003", load });',
  "240 | ",
  "241 |     expect(asked).toHaveLength(1);",
  "                        ^",
  "error: expect(received).toHaveLength(expected)",
  "",
  "Expected length: 1",
  "Received length: 0",
  "",
  "      at <anonymous> (/home/knoopx/Projects/gpuix-apps/mu/src/plugins/openfoodfacts/lib/detail.test.ts:241:19)",
  "(fail) readProduct > one barcode is read once a week, because the packet has not changed [0.14ms]",
  "",
  "6 tests failed:",
  "(fail) urls > a search asks for its page of the match and the fields a row needs [0.22ms]",
  "(fail) recordOf > the record is named by what it says it is [0.23ms]",
  "(fail) recordOf > a name is held to the length an answer carries [0.03ms]",
  "(fail) readProduct > a service that did not answer is a failure, not a missing product [0.10ms]",
  "(fail) readProduct > one barcode is read once a week, because the packet has not changed [0.14ms]",
  "",
  " 28 pass",
  " 6 fail",
  " 1 error",
  " 72 expect() calls",
  "Ran 34 tests across 3 files. [14.00ms]",
].join("\n");

const NAMES_ONLY = [
  '256 |     const screen = await logRow(call("c-ps", "ps aux | head -4", PS));',
  "257 | ",
  '258 |     expect(screen.codeMentions("/nix/store/firefox")).toBeGreaterThan(0);',
  '259 |     expect(screen.codeMentions("%CPU")).toBeGreaterThan(0);',
  '260 |     expect(screen.says("table · 3 rows · 11 columns")).toBe(true);',
  "                                                             ^",
  "error: expect(received).toBe(expected)",
  "",
  "Expected: true",
  "Received: false",
  "",
  "      at <anonymous> (/home/knoopx/Projects/gpuix-apps/mu/test/ui/lensRows.test.tsx:260:56)",
  "(fail) a call a lens read > a table keeps its columns aligned, which is why it is set in mono [80.13ms]",
  "--",
  "309 |     );",
  "310 | ",
  "311 |     expect(",
  '312 |       screen.says("ps aux · table · 40 rows · 6 columns · 10 not shown"),',
  "313 |     ).toBe(true);",
  "            ^",
  "error: expect(received).toBe(expected)",
  "",
  "Expected: true",
  "Received: false",
  "",
  "      at <anonymous> (/home/knoopx/Projects/gpuix-apps/mu/test/ui/lensRows.test.tsx:313:7)",
  "(fail) a call a lens read > a table longer than the grid says how much fell off, once, on the header [119.52ms]",
].join("\n");

const lines = (text: string): string[] => text.split("\n");

describe("bun's run", () => {
  test("the file header opens the file and the verdict lines name the tests", () => {
    const read = bunProvider.read(lines(RUN));
    expect(read).not.toBeNull();
    expect(read?.suites[0]?.name).toBe("payment.test.ts");
    expect(read?.suites[0]?.tests.map((test) => test.status)).toEqual([
      "passed",
      "failed",
      "passed",
    ]);

    expect(read?.suites[0]?.tests[1]?.name).toBe(
      "charge > retries a declined card",
    );
  });

  test("the code frame printed *above* the failure is the failure's own text", () => {
    const failed = bunProvider.read(lines(RUN))?.suites[0]?.tests[1];
    expect(failed?.error).toContain("error: expect(received).toBe(expected)");
    expect(failed?.error).toContain("Expected: 3");
    expect(failed?.error).toContain("/tmp/lensdemo/payment.test.ts:19:22");
  });

  test("a passing test keeps nothing of the frame it followed", () => {
    const tests = bunProvider.read(lines(RUN))?.suites[0]?.tests ?? [];
    expect(tests[2]?.error).toBe("");
  });

  test("the tally is bun's own last lines", () => {
    const read = bunProvider.read(lines(RUN));
    expect(read?.tally.passed).toBe(2);
    expect(read?.tally.failed).toBe(1);
    expect(read?.tally.declared).toBe(3);
    expect(read?.tally.suites).toBe(1);
    expect(read?.tally.duration).toBe("4.00ms");
  });

  test("a run cut to its tally still reads, with nothing to open", () => {
    const read = bunProvider.read(lines(SUMMARY_ONLY));
    expect(read?.suites).toHaveLength(0);
    expect(read?.tally.declared).toBe(35);
    expect(read?.tally.suites).toBe(4);
  });

  test("a tail that begins in the middle of a block still opens the run", () => {
    const read = bunProvider.read(lines(CUT_AND_LISTED));
    expect(read).not.toBeNull();
    expect(read?.stated).toBe(true);
    expect(read?.tally.declared).toBe(34);
    expect(read?.suites[0]?.tests[0]?.name).toBe(
      "readProduct > one barcode is read once a week, because the packet has not changed",
    );
  });

  test("bun names its failures again above the totals, and the row lists each once", () => {
    const names =
      bunProvider
        .read(lines(CUT_AND_LISTED))
        ?.suites[0]?.tests.map((t) => t.name) ?? [];

    expect(names).toHaveLength(5);
    expect(new Set(names).size).toBe(5);

    expect(bunProvider.read(lines(CUT_AND_LISTED))?.tally.failed).toBe(6);
    expect(bunProvider.read(lines(CUT_AND_LISTED))?.tally.suitesFailed).toBe(1);
    expect(bunProvider.read(lines(CUT_AND_LISTED))?.tally.passed).toBe(28);
  });

  test("the diff of what did not match is part of the failure's own text", () => {
    const failed = bunProvider.read(lines(ARRAY_DIFF))?.suites[0]?.tests[2];
    expect(failed?.status).toBe("failed");

    expect(failed?.error).toContain(
      "error: expect(received).toEqual(expected)",
    );
    expect(failed?.error).toContain('"changes panel"');
    expect(failed?.error).toContain("fuzzy.test.ts:59:56");
    expect(failed?.error).not.toContain("54 |");
  });

  test("a run whose summary was cut away still names its tests, and states no totals", () => {
    const read = bunProvider.read(lines(NAMES_ONLY));
    expect(read).not.toBeNull();

    expect(read?.stated).toBe(false);
    expect(read?.suites[0]?.tests.map((test) => test.status)).toEqual([
      "failed",
      "failed",
    ]);
    expect(read?.suites[0]?.tests[1]?.error).toContain(
      "error: expect(received).toBe(expected)",
    );
    expect(read?.tally.failed).toBe(0);

    expect(read?.suites[0]?.tests[0]?.error).not.toContain("313 |");
  });

  test("an answer that is neither a tally nor a set of names is not read as a run", () => {
    expect(bunProvider.read(lines("total 4\nsrc\npackage.json"))).toBeNull();
    expect(
      bunProvider.read(lines("23 | let x = 1;\n24 | let y = 2;")),
    ).toBeNull();
  });
});
