import type { GraphNode } from "adwaita-gpuix";
import { MAX_GRAPH_LANES } from "../constants";
import { lanesOf } from "./graph";
import type { VcsLaneRow, VcsRowView } from "../types";

export const isLaneRow = (row: VcsRowView): row is VcsLaneRow =>
  typeof (row as VcsLaneRow).revision === "string" &&
  Array.isArray((row as VcsLaneRow).parents);

export interface LaneRowSpec {
  key: string;

  id: string;

  label: string;

  quiet: boolean;

  names: readonly string[];

  author: string;

  when: string;

  picked: boolean;

  position: string;
  node: GraphNode;

  prev: GraphNode | null;
}

export interface LaneRows {
  specs: readonly LaneRowSpec[];
  laneCount: number;
}

export function laneRowsOf(rows: readonly VcsRowView[]): LaneRows | null {
  if (rows.length === 0 || !rows.every(isLaneRow)) return null;

  const revisions = rows as readonly VcsLaneRow[];
  const diagram = lanesOf(
    revisions.map((row) => ({ id: row.revision, parents: row.parents })),
  );

  if (diagram.laneCount > MAX_GRAPH_LANES) return null;

  if (revisions.length > 1) {
    const listed = new Set(revisions.map((row) => row.revision));
    const joined = revisions.some((row) =>
      row.parents.some((parent) => listed.has(parent)),
    );
    if (!joined) return null;
  }

  return {
    laneCount: diagram.laneCount,
    specs: diagram.nodes.map((node, index) => {
      const row = revisions[index];
      const id = row?.id ?? "";
      return {
        key: row?.key ?? node.id,
        id,
        label: row?.primary ?? "",
        quiet: row?.primaryMuted === true,
        names: row?.names ?? [],
        author: row?.author ?? "",
        when: row?.when ?? "",
        picked: row?.current === true,
        position: (row?.trailing ?? "").trim(),
        node,
        prev: index > 0 ? (diagram.nodes[index - 1] ?? null) : null,
      };
    }),
  };
}
