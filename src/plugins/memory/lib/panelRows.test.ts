import { describe, expect, test } from "bun:test";

import type { Concept, MemoryKind } from "../types";
import { memoryPanelRows } from "./panelRows";

const concept = (name: string, over: Partial<Concept> = {}): Concept => ({
  name,
  kind: "fact" as MemoryKind,
  scope: "project",
  projectId: null,
  summary: "one routing line",
  details: "the whole record",
  tags: [],
  attributes: [],
  links: [],
  importance: 50,
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  accessedAt: 0,
  accessCount: 0,
  sessionId: "",
  writeReason: "",
  ...over,
});

const columnOf = (row: unknown, icon: string): number =>
  optionOf(row).figures.findIndex((figure) => figure.icon === icon);

const optionOf = (
  row: unknown,
): {
  key: string;
  place?: string;
  icon: string;
  figures: { icon: string; text: string; chip?: boolean }[];
} =>
  row as {
    key: string;
    place?: string;
    icon: string;
    figures: { icon: string; text: string; chip?: boolean }[];
  };

describe("the memory panel's rows", () => {
  test("a row names its kind in its mark, and spends no words on its scope", () => {
    const [project, global] = memoryPanelRows(
      [concept("deploy-freeze"), concept("answer-style", { scope: "global" })],
      new Map(),
    );

    expect(project).toMatchObject({
      key: "deploy-freeze",
      label: "deploy-freeze",
    });

    for (const row of [project, global])
      expect(optionOf(row).place).toBeUndefined();

    expect(
      optionOf(
        memoryPanelRows(
          [concept("how-to", { kind: "procedure" })],
          new Map(),
        )[0],
      ).icon,
    ).not.toBe(optionOf(project).icon);
  });

  test("the tie figure appears only where the record is tied to another", () => {
    const [tied, lone] = memoryPanelRows(
      [concept("deploy-freeze"), concept("stray")],
      new Map([["deploy-freeze", 3]]),
    );

    expect(optionOf(tied).figures[0]).toEqual({ icon: "hub", text: "3" });
    expect(optionOf(lone).figures.some((figure) => figure.icon === "hub")).toBe(
      false,
    );
  });

  test("every row ends at the age of its last change", () => {
    const rows = memoryPanelRows(
      [concept("with-ties", { sessionId: "sess-9" }), concept("bare")],
      new Map([["with-ties", 3]]),
    );
    for (const row of rows) {
      expect(optionOf(row).figures.at(-1)?.icon).toBe("history");
    }
  });

  test("a figure a record does not state is absent, not a gap", () => {
    const [tied, bare] = memoryPanelRows(
      [
        concept("deploy-freeze", { sessionId: "sess-9" }),
        concept("stray", { sessionId: "" }),
      ],
      new Map([["deploy-freeze", 3]]),
    );

    expect(optionOf(tied).figures.map((figure) => figure.icon)).toEqual([
      "hub",
      "history",
    ]);
    expect(optionOf(bare).figures.map((figure) => figure.icon)).toEqual([
      "history",
    ]);
  });

  test("a packed row pays for no blank figure, and the order holds", () => {
    const rows = memoryPanelRows(
      [concept("deploy-freeze", { sessionId: "sess-9" }), concept("stray")],
      new Map([["deploy-freeze", 3]]),
    );
    const order = ["hub", "history"];

    for (const row of rows) {
      const figures = optionOf(row).figures;
      expect(figures.every((figure) => figure.text !== "")).toBe(true);
      expect(figures.map((figure) => figure.icon)).toEqual(
        order.filter((icon) => figures.some((figure) => figure.icon === icon)),
      );
    }
  });

  test("a page where no record has ties pays for no ties column", () => {
    const rows = memoryPanelRows(
      [concept("stray"), concept("also-stray")],
      new Map(),
    );

    for (const row of rows) {
      expect(optionOf(row).figures).toHaveLength(1);
      expect(optionOf(row).figures[0]).toMatchObject({ icon: "history" });
    }
  });
});
