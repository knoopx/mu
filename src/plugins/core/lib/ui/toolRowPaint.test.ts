import { describe, expect, test } from "bun:test";

import { buildTheme } from "adwaita-gpuix";

import {
  figureColumnsOf,
  rowKeysOf,
  toolStatusIcon,
  toolStatusTone,
  type ToolPaintRow,
} from "./toolRowPaint";

describe("the app's own status vocabulary", () => {
  test("a read that found nothing at the address warns, in the search mark", () => {
    expect(toolStatusTone("not-found")).toBe("warn");
    expect(toolStatusIcon("not-found")).toBe("search");
  });

  test("a match with nothing in it is quiet news, not a failure", () => {
    expect(toolStatusTone("no-results")).toBe("neutral");
    expect(toolStatusIcon("no-results")).toBe("search");
  });

  test("a source that refused the client warns, and says who stopped it", () => {
    expect(toolStatusTone("blocked")).toBe("warn");
    expect(toolStatusIcon("blocked")).toBe("shield");
  });

  test("a call that did not run, and one whose engine is missing, read as failures", () => {
    expect(toolStatusTone("failed")).toBe("bad");
    expect(toolStatusIcon("failed")).toBe("close");
    expect(toolStatusTone("unsupported")).toBe("bad");
    expect(toolStatusIcon("unsupported")).toBe("warning");
  });
});

describe("a plugin's own words", () => {
  test("its extras win where the word means something else there", () => {
    expect(toolStatusTone("not-found", { "not-found": "neutral" })).toBe(
      "neutral",
    );
    expect(toolStatusTone("unsupported", { unsupported: "warn" })).toBe("warn");
  });

  test("extras only name the exceptions and inherit the rest", () => {
    expect(toolStatusTone("failed", { empty: "neutral" })).toBe("bad");
    expect(toolStatusIcon("no-results", { done: "check" })).toBe("search");
  });

  test("a word core has no opinion about is drawn quietly, not as a failure", () => {
    expect(toolStatusTone("too-many-tiles")).toBe("neutral");
    expect(toolStatusIcon("too-many-tiles")).toBe("info");
    expect(toolStatusTone("done", { done: "ok" })).toBe("ok");
  });
});

describe("the id column a list of rows reserves", () => {
  const t = buildTheme("nightsky", null);
  const row = (id: string): ToolPaintRow => ({
    key: `row-${id}`,
    id,
    primary: "a line of the answer",
    secondary: "",
    badge: "",
  });

  test("it is as wide as the widest id this list holds", () => {
    const long = figureColumnsOf([row("8"), row("5120")], t);
    const short = figureColumnsOf([row("8"), row("96")], t);
    expect(long.id).toBeGreaterThan(short.id);
  });

  test("it is nothing at all when no row carries an id", () => {
    expect(figureColumnsOf([row(""), row("")], t).id).toBe(0);
  });
});

describe("the figure column a list of rows reserves", () => {
  const t = buildTheme("nightsky", null);
  const row = (
    figure: { lead: string; detail: string } | null,
  ): ToolPaintRow => ({
    key: `row-${figure?.lead ?? "none"}`,
    primary: "a line of the answer",
    secondary: "",
    badge: "",
    ...(figure === null ? {} : { figure }),
  });

  test("it is as wide as the wider of its two lines, measured at their own sizes", () => {
    const wide = figureColumnsOf(
      [row({ lead: "1,234,567.89 USD", detail: "+1.00 +0.01%" })],
      t,
    );
    const narrow = figureColumnsOf([row({ lead: "8", detail: "" })], t);
    expect(wide.figure).toBeGreaterThan(narrow.figure);
  });

  test("a long move under a short price still pays for itself", () => {
    const priceOnly = figureColumnsOf([row({ lead: "8.00", detail: "" })], t);
    const withMove = figureColumnsOf(
      [row({ lead: "8.00", detail: "-1,234.56 -12.34%" })],
      t,
    );
    expect(withMove.figure).toBeGreaterThan(priceOnly.figure);
  });

  test("a list whose rows state no figure reserves nothing for one", () => {
    expect(figureColumnsOf([row(null), row(null)], t).figure).toBe(0);
  });

  test("a badge riding in the lead line leaves the figures column free", () => {
    const inFigures = figureColumnsOf([{ ...row(null), badge: "NASDAQ" }], t);
    const inLead = figureColumnsOf(
      [{ ...row(null), badge: "NASDAQ", badgeOn: "lead" }],
      t,
    );
    expect(inFigures.badge).toBeGreaterThan(0);
    expect(inLead.badge).toBe(0);
  });
});

describe("the key a row is known by", () => {
  test("every naming field goes into it, in the order it is named", () => {
    const keyOf = rowKeysOf();
    expect(keyOf(["ACME", "north", "NASDAQ:ACME"])).toBe(
      "ACME-north-NASDAQ:ACME",
    );
  });

  test("a naming field with nothing in it is left out", () => {
    const keyOf = rowKeysOf();
    expect(keyOf(["ACME", "  ", "NASDAQ:ACME"])).toBe("ACME-NASDAQ:ACME");
  });

  test("one listing pricing two rows still gives each row its own key", () => {
    const keyOf = rowKeysOf();

    // One ticker held in two places: the broker tells the rows apart.
    expect(keyOf(["ACME", "north", "NASDAQ:ACME"])).toBe(
      "ACME-north-NASDAQ:ACME",
    );
    expect(keyOf(["ACME", "south", "NASDAQ:ACME"])).toBe(
      "ACME-south-NASDAQ:ACME",
    );

    // And a row whose every naming field repeats is numbered, not left to share
    // the key of the row before it.
    expect(keyOf(["ACME", "north", "NASDAQ:ACME"])).toBe(
      "ACME-north-NASDAQ:ACME-2",
    );
  });
});
