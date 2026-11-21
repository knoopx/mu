import { describe, expect, test } from "bun:test";
import { buildTheme } from "adwaita-gpuix";

import { callArgsCharsOf, codemodeViewOf } from "./toolView";
import type { ToolTranscriptItem } from "../agent/transcriptState";

const callOf = (index: number, cost: number | null = null) => ({
  name: `tool-${String(index)}`,
  args: "{}",
  status: "ok",
  durationMs: 10,
  cost,
  error: "",
});

const itemOf = (calls: unknown[]): ToolTranscriptItem =>
  ({
    type: "tool",
    id: "c",
    name: "codemode",
    status: "ok",
    output: "",
    args: { code: "text(1);" },
    details: { calls },
  }) as unknown as ToolTranscriptItem;

const ten = Array.from({ length: 10 }, (_, i) => callOf(i + 1));

describe("codemodeViewOf", () => {
  test("a short run answers with one line per call", () => {
    const view = codemodeViewOf(itemOf(ten.slice(0, 3)));
    expect(view.calls.map((call) => call.name)).toEqual([
      "tool-1",
      "tool-2",
      "tool-3",
    ]);
    expect(view.earlier).toBe(0);
    expect(view.calls[0]?.duration).toBe("10ms");
  });

  test("a long run keeps the calls it made last and says what it dropped", () => {
    const view = codemodeViewOf(itemOf(ten));
    expect(view.calls[0]?.name).toBe("tool-3");
    expect(view.calls.at(-1)?.name).toBe("tool-10");
    expect(view.earlier).toBe(2);
  });

  test("one priced call rides its own line, a bill of several is the block's", () => {
    const one = codemodeViewOf(itemOf([callOf(1, 0.01), callOf(2, null)]));
    expect(one.cost).toBe("");

    expect(one.calls[0]?.duration).toBe("10ms");
    expect(one.calls[0]?.cost).toBe("$0.01");

    const two = codemodeViewOf(itemOf([callOf(1, 0.01), callOf(2, 0.02)]));
    expect(two.cost).toBe("Model calls: $0.03");
  });

  test("a call still running states no duration it has not made", () => {
    const view = codemodeViewOf(
      itemOf([{ ...callOf(1), status: "running", durationMs: null }]),
    );
    expect(view.calls[0]?.duration).toBe("");
    expect(view.calls[0]?.cost).toBe("");
  });

  test("a call that failed keeps its reason with the line that made it", () => {
    const view = codemodeViewOf(
      itemOf([
        { ...callOf(1), status: "error", error: "blocked(guardrails/uv)" },
      ]),
    );
    expect(view.calls[0]?.status).toBe("error");
    expect(view.calls[0]?.error).toBe("blocked(guardrails/uv)");
  });
});

const t = buildTheme("nightsky", null);

const PATH_CALL = {
  name: "vcs-file-diff",
  args: '{"from":"rpmskusn-","to":"rpmskusn","path":"src/plugins/mercadona/lib/answer.ts"}',
  status: "ok",
  durationMs: 3_000,
  cost: null,
  error: "",
};

describe("the payload is cut to the line that carries it", () => {
  test("a wide band carries the payload and a narrow band carries less of it", () => {
    const wide = codemodeViewOf(itemOf([PATH_CALL]), {
      theme: t,
      band: 1_200,
    }).calls[0]!;
    const narrow = codemodeViewOf(itemOf([PATH_CALL]), {
      theme: t,
      band: 480,
    }).calls[0]!;

    expect(wide.args.length).toBeGreaterThan(narrow.args.length);

    expect(narrow.args.endsWith("…")).toBe(true);
    const chars = callArgsCharsOf(t, 480, {
      name: PATH_CALL.name,
      cost: "",
      durationChars: "3.0s".length,
    });
    expect(narrow.args.length).toBeLessThanOrEqual(chars);

    expect(chars).toBeGreaterThan(30);
    expect(chars).toBeLessThan(60);
  });

  test("a line with no room for a payload carries none", () => {
    const none = codemodeViewOf(itemOf([PATH_CALL]), {
      theme: t,
      band: 100,
    }).calls[0]!;

    expect(none.args).toBe("");

    expect(none.name).toBe("vcs-file-diff");
    expect(none.duration).toBe("3.0s");
  });

  test("with no band to measure, pi's ceiling alone decides", () => {
    const view = codemodeViewOf(itemOf([PATH_CALL]));
    expect(view.calls[0]?.args.length).toBeLessThanOrEqual(80);

    const room = callArgsCharsOf(t, 1_200, {
      name: PATH_CALL.name,
      cost: "",
      durationChars: "3.0s".length,
    });
    expect(room).toBeGreaterThan(100);
  });
});

describe("one duration column for the block", () => {
  const longArgs =
    '{"path":"src/plugins/core/components/CodemodeToolRows.tsx"}';

  const of = (durationMs: number) => ({
    ...PATH_CALL,
    args: longArgs,
    durationMs,
  });

  test("the column is as wide as the widest duration the block shows", () => {
    const view = codemodeViewOf(itemOf([of(3_000), of(12_500)]));

    expect(view.calls.map((call) => call.duration)).toEqual(["3.0s", "12.5s"]);
    expect(view.durationChars).toBe("12.5s".length);
  });

  test("a running call with no duration yet pays nothing for the column", () => {
    const view = codemodeViewOf(
      itemOf([
        {
          ...PATH_CALL,
          args: longArgs,
          status: "running",
          durationMs: null,
        },
      ]),
    );

    expect(view.calls[0]?.duration).toBe("");
    expect(view.durationChars).toBe(0);
  });

  test("every line cuts its payload to the shared column, not to its own figure", () => {
    const narrow = codemodeViewOf(itemOf([of(3_000), of(12_500)]), {
      theme: t,
      band: 420,
    });

    const [short, wide] = narrow.calls;
    expect(short?.duration).toBe("3.0s");
    expect(wide?.duration).toBe("12.5s");

    // A shorter figure buys no extra payload: both lines fit the same column.
    expect(short?.args.length).toBe(wide?.args.length);

    const chars = callArgsCharsOf(t, 420, {
      name: PATH_CALL.name,
      cost: "",
      durationChars: narrow.durationChars,
    });
    expect(short?.args.length).toBeLessThanOrEqual(chars);

    // Had the narrow line paid only for "3.0s", it would have claimed more.
    expect(chars).toBeLessThan(
      callArgsCharsOf(t, 420, {
        name: PATH_CALL.name,
        cost: "",
        durationChars: "3.0s".length,
      }),
    );
  });

  test("a dropped call does not widen the column the shown lines pay for", () => {
    const many: unknown[] = [
      { ...PATH_CALL, args: longArgs, durationMs: 3_600_000 },
      ...Array.from({ length: 8 }, () => of(12_500)),
    ];

    const view = codemodeViewOf(itemOf(many));
    expect(view.earlier).toBe(1);
    expect(view.durationChars).toBe("12.5s".length);
  });
});
