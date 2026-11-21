import { describe, expect, test } from "bun:test";
import { MAX_GRAPH_LANES } from "../constants";
import { laneRowsOf } from "./graphRows";
import type { VcsLaneRow, VcsRowView } from "../types";

const revision = (over: Partial<VcsLaneRow> = {}): VcsLaneRow => ({
  key: "lwkqvtz4pwus",
  id: "lwkqvtz4pwus",
  primary: "fix(vcs): draw the log as its own history",
  secondary: "knoopx@example.com · 2026-11-14 12:41:07 · 41c0d7b2f9ae",
  badge: "",
  revision: "41c0d7b2f9ae",
  parents: ["7ce44a19bd08"],
  current: false,
  names: [],
  author: "knoopx@example.com",
  when: "2026-11-14 12:41",
  ...over,
});

const tableRow = (key: string): VcsRowView => ({
  key,
  id: key,
  primary: "src/plugins/vcs/lib/ops.ts",
  secondary: "12 → 18",
  badge: "modified",
});

describe("the picture a vcs answer is drawn from", () => {
  test("a straight stack is one lane, and row i stands on node i", () => {
    const rows = [
      revision({ revision: "41c0d7b2f9ae", parents: ["7ce44a19bd08"] }),
      revision({ revision: "7ce44a19bd08", parents: ["563c2add2d1f"] }),
      revision({ revision: "563c2add2d1f", parents: [] }),
    ];
    const lanes = laneRowsOf(rows);
    expect(lanes).not.toBeNull();
    expect(lanes?.laneCount).toBe(1);

    expect(lanes?.specs.map((spec) => spec.node.id)).toEqual(
      rows.map((row) => row.revision),
    );
    expect(lanes?.specs.map((spec) => spec.node.offset)).toEqual([0, 0, 0]);
  });

  test("a chain carries its lane down, and the last row only receives it", () => {
    const lanes = laneRowsOf([
      revision({ revision: "41c0d7b2f9ae", parents: ["7ce44a19bd08"] }),
      revision({ revision: "7ce44a19bd08", parents: ["563c2add2d1f"] }),
      revision({ revision: "563c2add2d1f", parents: [] }),
    ]);

    expect(lanes?.specs.map((spec) => spec.node.routes.length > 0)).toEqual([
      true,
      true,
      false,
    ]);
    expect(lanes?.specs[2]?.prev?.id).toBe("7ce44a19bd08");
  });

  test("the row the working copy stands on is the one marked for the accent dot", () => {
    const lanes = laneRowsOf([
      revision({
        current: true,
        revision: "41c0d7b2f9ae",
        parents: ["7ce44a19bd08"],
      }),
      revision({
        current: false,
        key: "nz3xkq7wvpml",
        id: "nz3xkq7wvpml",
        revision: "7ce44a19bd08",
        parents: [],
      }),
    ]);
    expect(lanes?.specs.map((spec) => spec.picked)).toEqual([true, false]);
  });

  test("a change row prints its change id and not the commit its lane is keyed by", () => {
    const lanes = laneRowsOf([
      revision({
        key: "lwkqvtz4pwus",
        id: "lwkqvtz4pwus",
        revision: "41c0d7b2f9ae",
        parents: ["7ce44a19bd08"],
      }),
      revision({
        key: "nz3xkq7wvpml",
        id: "nz3xkq7wvpml",
        revision: "7ce44a19bd08",
        parents: [],
      }),
    ]);

    expect(lanes?.specs.map((spec) => spec.id)).toEqual([
      "lwkqvtz4pwus",
      "nz3xkq7wvpml",
    ]);
  });

  test("an operation row leads with the id its lane is keyed by", () => {
    const lanes = laneRowsOf([
      revision({
        key: "01k3f9a4",
        id: "01k3f9a4",
        revision: "01k3f9a4",
        parents: ["01k3f9b7"],
        names: [],
      }),
      revision({
        key: "01k3f9b7",
        id: "01k3f9b7",
        revision: "01k3f9b7",
        parents: [],
        names: [],
      }),
    ]);

    expect(lanes?.specs.map((spec) => spec.id)).toEqual([
      "01k3f9a4",
      "01k3f9b7",
    ]);
  });

  test("a history of one change is still a history", () => {
    const lanes = laneRowsOf([
      revision({
        current: true,
        revision: "41c0d7b2f9ae",
        parents: ["7ce44a19bd08"],
      }),
    ]);
    expect(lanes).not.toBeNull();
    expect(lanes?.laneCount).toBe(1);
    expect(lanes?.specs[0]?.node.routes.length).toBe(1);
    expect(lanes?.specs.map((spec) => spec.picked)).toEqual([true]);
  });

  test("a merge is one row that carries two lanes", () => {
    const lanes = laneRowsOf([
      revision({
        revision: "m0m0m0m0m0m0",
        parents: ["a1a1a1a1a1a1", "b1b1b1b1b1b1"],
      }),
      revision({ revision: "a1a1a1a1a1a1", parents: [] }),
      revision({ revision: "b1b1b1b1b1b1", parents: [] }),
    ]);
    expect(lanes?.laneCount).toBe(2);
  });

  test("the names, the author and the minute ride the row that stands on them", () => {
    const lanes = laneRowsOf([
      revision({
        revision: "41c0d7b2f9ae",
        parents: ["7ce44a19bd08"],
        names: ["main", "origin/main"],
        author: "knoopx@example.com",
        when: "2026-11-14 12:41",
      }),
      revision({ revision: "7ce44a19bd08", parents: [] }),
    ]);
    expect(lanes?.specs[0]?.names).toEqual(["main", "origin/main"]);
    expect(lanes?.specs[0]?.author).toBe("knoopx@example.com");
    expect(lanes?.specs[0]?.when).toBe("2026-11-14 12:41");
  });

  test("a numbered answer keeps its numbers in the picture", () => {
    const lanes = laneRowsOf([
      revision({ parents: ["7ce44a19bd08"], trailing: "#1" }),
      revision({
        key: "nz3xkq7wvpml",
        id: "nz3xkq7wvpml",
        revision: "7ce44a19bd08",
        parents: [],
        trailing: "#2",
      }),
    ]);
    expect(lanes?.specs.map((spec) => spec.position)).toEqual(["#1", "#2"]);

    expect(
      laneRowsOf([revision({ parents: ["7ce44a19bd08"] })])?.specs[0]?.position,
    ).toBe("");
  });
});

describe("when an answer is drawn as a table instead", () => {
  test("rows that are not revisions have no lanes to stand behind", () => {
    expect(laneRowsOf([tableRow("hunk-1"), tableRow("hunk-2")])).toBeNull();
  });

  test("a revset that picks revisions out of a history opens a lane per row, and that is not a picture", () => {
    const rows = Array.from({ length: MAX_GRAPH_LANES + 1 }, (_, index) =>
      revision({
        key: `r${String(index)}`,
        id: `r${String(index)}`,
        revision: `c${String(index)}c${String(index)}c${String(index)}`,
        parents: [`gone${String(index)}0`],
      }),
    );
    expect(laneRowsOf(rows)).toBeNull();
  });

  test("dots with nothing joined are rows, not a picture", () => {
    const rows = [
      revision({
        key: "a",
        revision: "41c0d7b2f9ae",
        parents: ["00000000000a"],
      }),
      revision({
        key: "b",
        id: "b",
        revision: "7ce44a19bd08",
        parents: ["00000000000b"],
      }),
    ];
    expect(laneRowsOf(rows)).toBeNull();
  });

  test("an empty answer has no diagram, and no crash looking for one", () => {
    expect(laneRowsOf([])).toBeNull();
  });
});
