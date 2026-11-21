import {
  generateGraphData,
  graphLaneCount,
  type GraphNode,
} from "adwaita-gpuix";

export interface LaneInput {
  id: string;
  parents: readonly string[];
}

export interface LaneDiagram {
  nodes: readonly GraphNode[];
  laneCount: number;
}

export function lanesOf(revisions: readonly LaneInput[]): LaneDiagram {
  const nodes = generateGraphData(
    revisions.map((revision) => ({
      id: revision.id,
      parents: [...revision.parents],
    })),
  );
  return { nodes, laneCount: graphLaneCount(nodes) };
}
