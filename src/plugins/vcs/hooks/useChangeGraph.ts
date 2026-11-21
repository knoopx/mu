import { useMemo } from "react";
import { type GraphNode } from "adwaita-gpuix";
import { type Change } from "adwaita-gpuix";
import { lanesOf } from "../lib/graph";

export interface ChangeGraph {
  graph: readonly GraphNode[];
  laneCount: number;
}

export function changeGraphOf(rows: readonly Change[]): ChangeGraph {
  const diagram = lanesOf(
    rows.map((change) => ({ id: change.commit_id, parents: change.parents })),
  );
  return { graph: diagram.nodes, laneCount: diagram.laneCount };
}

export function useChangeGraph(rows: readonly Change[]): ChangeGraph {
  return useMemo(() => changeGraphOf(rows), [rows]);
}
