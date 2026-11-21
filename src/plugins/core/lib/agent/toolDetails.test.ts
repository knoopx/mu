import { describe, expect, test } from "bun:test";

import {
  detailRowsWithId,
  drawnStatusOf,
  figureHeadOf,
  figureOf,
  figureTailOf,
} from "./toolDetails";

interface Row {
  id: string;
}

interface Figure {
  status: unknown;
  hits: unknown;
  query?: unknown;
  sql?: unknown;
  error?: unknown;
  elapsedMs?: unknown;
  cached?: unknown;
}

const STATUSES = ["ok", "no-results", "failed"] as const;

describe("figureHeadOf", () => {
  test("it hands back the figure and its state word together", () => {
    const head = figureHeadOf<Figure, (typeof STATUSES)[number]>(
      { status: "no-results", hits: [] },
      STATUSES,
      ["hits"],
    );
    expect(head?.status).toBe("no-results");
    expect(head?.figure.hits).toEqual([]);
  });

  test("a state word outside the plugin's vocabulary is not an answer", () => {
    expect(
      figureHeadOf<Figure, (typeof STATUSES)[number]>(
        { status: "sort-of", hits: [] },
        STATUSES,
      ),
    ).toBeNull();
  });

  test("a row list that is not a list is a shape it cannot paint", () => {
    expect(
      figureHeadOf<Figure, (typeof STATUSES)[number]>(
        { status: "ok", hits: "not a list" },
        STATUSES,
        ["hits"],
      ),
    ).toBeNull();
  });

  test("something that is not a record at all is refused", () => {
    expect(
      figureHeadOf<Figure, (typeof STATUSES)[number]>([], STATUSES),
    ).toBeNull();
    expect(
      figureHeadOf<Figure, (typeof STATUSES)[number]>(null, STATUSES),
    ).toBeNull();
  });
});

describe("figureOf", () => {
  test("it reads the head and paints the body the plugin wrote", () => {
    const figure = figureOf(
      { status: "ok", hits: [{ id: "1" }], query: "oat milk" },
      STATUSES,
      (read: Figure) => ({
        query: String(read.query),
        hits: detailRowsWithId(read.hits, (entry) =>
          typeof entry === "object" && entry !== null ? (entry as Row) : null,
        ),
      }),
      ["hits"],
    );
    expect(figure).toEqual({
      query: "oat milk",
      hits: [{ id: "1" }],
      status: "ok",
    });
  });

  test("a head it refuses takes the whole figure with it", () => {
    expect(
      figureOf(
        { status: "sort-of", hits: [{ id: "1" }], query: "oat milk" },
        STATUSES,
        (read: Figure) => ({ query: String(read.query) }),
      ),
    ).toBeNull();
    expect(
      figureOf(
        { status: "ok", hits: "not a list", query: "oat milk" },
        STATUSES,
        (read: Figure) => ({ query: String(read.query) }),
        ["hits"],
      ),
    ).toBeNull();
  });

  test("the state word is the head's, whatever the answer carries", () => {
    const figure = figureOf(
      { status: "failed", hits: [] },
      STATUSES,
      (read: Figure) => ({ hits: read.hits, status: "ok" }),
      ["hits"],
    );
    expect(figure?.status).toBe("failed");
  });

  test("the tail stays the body's, so a figure that states none grows none", () => {
    const figure = figureOf(
      { status: "ok", sql: "select 1" },
      STATUSES,
      () => ({
        sql: "select 1",
      }),
    );
    expect(figure).toEqual({ sql: "select 1", status: "ok" });
    expect(figure).not.toHaveProperty("cached");
  });
});

describe("figureTailOf", () => {
  test("it reads the three fields a figure closes with", () => {
    expect(
      figureTailOf({ error: "the hub refused", elapsedMs: 12, cached: true }),
    ).toEqual({ error: "the hub refused", elapsedMs: 12, cached: true });
  });

  test("a figure that said nothing about itself is a fresh, clean read", () => {
    expect(figureTailOf({})).toEqual({
      error: "",
      elapsedMs: 0,
      cached: false,
    });
  });
});

describe("drawnStatusOf", () => {
  test("a call that failed is failed whatever its figure answered", () => {
    expect(
      drawnStatusOf("error", { status: "ok" }, "failed", "no-results"),
    ).toBe("failed");
  });

  test("a figure that is not this plugin's shape takes the plugin's own empty word", () => {
    expect(drawnStatusOf("done", null, "failed", "not-found")).toBe(
      "not-found",
    );
    expect(drawnStatusOf("done", { status: "ok" }, "failed", "not-found")).toBe(
      "ok",
    );
  });
});

describe("detailRowsWithId", () => {
  test("a row with nothing to key it by is dropped, not drawn blank", () => {
    const rows: unknown[] = [
      { id: "a" },
      { id: "" },
      null,
      "junk",
      { id: "b" },
    ];
    expect(
      detailRowsWithId<Row>(rows, (entry) => {
        if (typeof entry !== "object" || entry === null) return null;
        const id = (entry as { id?: unknown }).id;
        return typeof id === "string" ? { id } : null;
      }),
    ).toEqual([{ id: "a" }, { id: "b" }]);
  });
});
