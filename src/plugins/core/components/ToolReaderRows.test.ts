import { describe, expect, test } from "bun:test";

import type { ToolTranscriptItem } from "../lib/agent/transcriptState";
import { errorLineOf } from "../lib/agent/toolPreview";
import type { ToolPaintRow } from "../lib/ui/toolRowPaint";
import { ToolAnswerBody } from "./ToolAnswerBody";
import { toolReaderOf, type ToolReaderRows } from "./ToolReaderRows";

interface ProbeView {
  status: string;
  query: string;
  error: string;
}

const item = (over: Partial<ToolTranscriptItem>): ToolTranscriptItem =>
  ({
    kind: "tool",
    id: "tool-1",
    toolCallId: "call-1",
    name: "probe-search",
    args: { query: "soldering iron" },
    status: "done",
    output: "",
    details: {},
    ...over,
  }) as ToolTranscriptItem;

const VIEW: ProbeView = {
  status: "ok",
  query: "soldering iron",
  error: "",
};

const readerShowing = (
  view: ProbeView | null,
  over: Partial<ToolReaderRows<ProbeView>> = {},
) =>
  toolReaderOf<ProbeView>({
    viewOf: () => view,
    running: { "probe-search": "searching the market" },
    runningDefault: "reading the market",
    empty: { "probe-search": "nothing on the shelf" },
    emptyDefault: "nothing matched",

    scopeOf: (_tool, view) =>
      view.status === "failed"
        ? errorLineOf(view.error)
        : `${view.query} · 12 hits`,
    failure: "the market read failed",
    ...over,
  });

const answers = (over: Partial<ToolReaderRows<ProbeView>> = {}) =>
  readerShowing(VIEW, over);

const probeRow = (named: string): ToolPaintRow => ({
  key: named,
  id: named,
  primary: named,
  secondary: "",
  badge: "",
});

const bodyPropsOf = (
  rows: ReturnType<typeof toolReaderOf>,
  at: ToolTranscriptItem,
): {
  view: unknown;
  rows: readonly unknown[];
  sections: readonly unknown[];
  error: string;
  failure: string;
} => {
  const element = rows.body(at);
  expect(element.type).toBe(ToolAnswerBody);
  return element.props as {
    view: unknown;
    rows: readonly unknown[];
    sections: readonly unknown[];
    error: string;
    failure: string;
  };
};

describe("the header line", () => {
  test("a call still running says what its own tool is doing", () => {
    expect(answers().preview(item({ status: "running" }))).toBe(
      "searching the market",
    );
  });

  test("a tool with no words of its own takes the plugin's default", () => {
    expect(
      answers().preview(item({ name: "probe-other", status: "running" })),
    ).toBe("reading the market");
  });

  test("an answered call shows the scope the plugin wrote", () => {
    expect(answers().preview(item({}))).toBe("soldering iron · 12 hits");
  });

  test("a status the plugin calls empty answers with the tool's own words", () => {
    const empty = readerShowing({ ...VIEW, status: "no-results" });
    expect(empty.preview(item({}))).toBe("nothing on the shelf");
    expect(empty.preview(item({ name: "probe-other" }))).toBe(
      "nothing matched",
    );
  });

  test("a plugin's own `clean` list decides which statuses read as empty", () => {
    const missing = readerShowing(
      { ...VIEW, status: "not-found" },
      {
        clean: ["no-results"],
      },
    );
    expect(missing.preview(item({}))).toBe("soldering iron · 12 hits");
  });

  test("a stated status answers the same whatever tool it belongs to", () => {
    const refused = readerShowing(
      { ...VIEW, status: "unsupported" },
      {
        stated: { unsupported: "the market needs a key" },
      },
    );
    expect(refused.preview(item({}))).toBe("the market needs a key");
  });

  test("a read that did not finish shows its reason instead of its scope", () => {
    const failed = readerShowing({
      status: "failed",
      query: "soldering iron",
      error: "no answer in 900ms",
    });
    expect(failed.preview(item({ status: "error" }))).toBe(
      "no answer in 900ms",
    );
  });

  test("a failed read that said nothing still says the call ended", () => {
    const silent = readerShowing(
      { status: "failed", query: "", error: "" },
      {
        scopeOf: () => "",
      },
    );
    expect(silent.preview(item({ status: "error" }))).toBe("failed");
  });

  test("a call this plugin has no view for falls back to what the call printed", () => {
    expect(
      readerShowing(null).preview(
        item({ status: "error", output: "no such tool" }),
      ),
    ).toBe("no such tool");
  });
});

describe("the chips", () => {
  test("the plugin's own figures ride the header", () => {
    const rows = answers({
      chipsOf: (view) => [{ label: "scope", value: view.query }],
    });
    expect(rows.chips(item({}))).toEqual([
      { label: "scope", value: "soldering iron" },
    ]);
  });

  test("a reader that draws no chips answers with none", () => {
    expect(answers().chips(item({}))).toEqual([]);
  });

  test("no view answers with no chips, and no made-up figure stands in", () => {
    const rows = readerShowing(null, {
      chipsOf: (view) => [{ label: "scope", value: view.query }],
    });
    expect(rows.chips(item({}))).toEqual([]);
  });
});

describe("the plate", () => {
  test("a reader with nothing to say about the plate leaves it to the log", () => {
    expect(answers().tone).toBeUndefined();
  });

  test("a reader that colours against the grain names the wash", () => {
    const blocked = readerShowing(
      { ...VIEW, status: "blocked" },
      {
        toneOf: (view) => (view.status === "blocked" ? "warn" : undefined),
      },
    );
    expect(blocked.tone?.(item({}))).toBe("warn");
  });

  test("a plate word the reader does not wear leaves the log's own rule in place", () => {
    const rows = answers({
      toneOf: (view) => (view.status === "blocked" ? "warn" : undefined),
    });
    expect(rows.tone?.(item({}))).toBeUndefined();
    expect(
      readerShowing(null, { toneOf: () => "warn" }).tone?.(item({})),
    ).toBeUndefined();
  });
});

describe("the body", () => {
  test("the rows, the groups and the answer's own line reach the body", () => {
    const rows = answers({
      rowsOf: (view) => [probeRow(view.query)],
      sectionsOf: () => [{ title: "declared", rows: [probeRow("declared")] }],
      errorOf: (view) => view.error,
    });
    const props = bodyPropsOf(rows, item({}));
    expect(props.rows).toEqual([probeRow("soldering iron")]);
    expect(props.sections).toEqual([
      { title: "declared", rows: [probeRow("declared")] },
    ]);
    expect(props.error).toBe("");
    expect(props.failure).toBe("the market read failed");
  });

  test("what the answer admits about itself is what the row ends with", () => {
    const rows = answers({ errorOf: (view) => view.error });
    const props = bodyPropsOf(
      rows,
      item({ status: "error", output: "the market refused" }),
    );
    expect(props.error).toBe("");
    expect(props.failure).toBe("the market read failed");

    const refused = readerShowing(
      { ...VIEW, error: "the market refused" },
      {
        errorOf: (view) => view.error,
      },
    );
    expect(bodyPropsOf(refused, item({})).error).toBe("the market refused");
  });

  test("a call with no view is handed null, which is the body's own unknown plate", () => {
    const props = bodyPropsOf(readerShowing(null), item({}));
    expect(props.view).toBeNull();

    expect(props.rows).toEqual([]);
    expect(props.sections).toEqual([]);
  });
});
