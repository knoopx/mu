import { describe, expect, test } from "bun:test";
import type { Change } from "adwaita-gpuix";
import { changeGraphOf } from "./useChangeGraph";

const change = (
  change_id: string,
  commit_id: string,
  parents: string[],
): Change => ({
  change_id,
  commit_id,
  description: `${change_id}`,
  author: "knoopx",
  timestamp: "2026-11-14 09:41:12 +01:00",
  immutable: false,
  empty: false,
  has_conflicts: false,
  parents,
});

const STRAIGHT: Change[] = [
  change("lwkqvtz4pwus", "2b7f60d4ac19", ["563c2add2d1f"]),
  change("xuxtywxwsupv", "563c2add2d1f", ["31d1e6d70659"]),
  change("suywnypuzmsz", "31d1e6d70659", ["9c1f4b7ad2e6"]),
];

describe("the change stack's lanes", () => {
  test("a straight stack is one lane, and every row stands in it", () => {
    const { graph, laneCount } = changeGraphOf(STRAIGHT);
    expect(laneCount).toBe(1);
    expect(graph.map((node) => node.offset)).toEqual([0, 0, 0]);
  });

  test("row i of the list is node i of the diagram — the gutter is read by index", () => {
    const { graph } = changeGraphOf(STRAIGHT);
    expect(graph.map((node) => node.id)).toEqual(
      STRAIGHT.map((entry) => entry.commit_id),
    );
  });

  test("two heads make two lanes, and the change they share joins them", () => {
    const rows = [
      change("aaaheadone", "a1a1a1a1a1a1", ["b2b2b2b2b2b2"]),
      change("aaaheadtwo", "c3c3c3c3c3c3", ["d4d4d4d4d4d4"]),
      change("aacommon", "d4d4d4d4d4d4", []),
    ];
    const { graph, laneCount } = changeGraphOf(rows);
    expect(laneCount).toBe(2);

    expect(graph[2]?.routes.length ?? 0).toBeGreaterThan(0);
  });

  test("a merge is one row that carries both lanes into its dot", () => {
    const rows = [
      change("aamergexx", "m0m0m0m0m0m0", ["c1c1c1c1c1c1", "c2c2c2c2c2c2"]),
      change("aaparent1", "c1c1c1c1c1c1", []),
      change("aaparent2", "c2c2c2c2c2c2", []),
    ];
    const { graph, laneCount } = changeGraphOf(rows);
    expect(laneCount).toBe(2);
    expect(graph[0]?.routes.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  test("a parent named by change id instead of commit id invents a lane per row", () => {
    const rows = STRAIGHT.map((entry, i) => ({
      ...entry,
      parents: [STRAIGHT[i + 1]?.change_id ?? ""].filter((id) => id !== ""),
    }));
    const { laneCount } = changeGraphOf(rows);
    expect(laneCount).toBe(rows.length);
  });
});
