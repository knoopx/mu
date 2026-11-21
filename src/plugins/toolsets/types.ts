import type {
  ToolsetRecord,
  ToolsetToolRef,
} from "../core/lib/plugin/toolsets";

export type { ToolsetRecord, ToolsetToolRef };

export type ToolsetState = "loaded" | "partial" | "deferred";

export interface ToolsetRow {
  name: string;
  summary: string;

  tools: ToolsetToolRef[];

  size: number;
  state: ToolsetState;
}

export interface ToolsetsFigure {
  status: "ok" | "none";

  rows: ToolsetRow[];

  total: number;
  loaded: number;

  cut?: number;

  toolsCut?: number;
}

export interface ToolsetSource {
  toolsets(): ToolsetRecord[];

  active(): string[];
}
