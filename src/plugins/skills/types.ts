import {
  SKILLS_FORGET_TOOL,
  SKILLS_GRAPH_TOOL,
  SKILLS_LIST_TOOL,
  SKILLS_READ_TOOL,
  SKILLS_SEARCH_TOOL,
  SKILLS_WRITE_TOOL,
} from "./constants";

export interface SkillRow {
  name: string;

  description: string;

  body: string;

  origin: "build" | "written";

  plugin: string;

  reason: string;
  sessionId: string;

  related: string[];

  version: number;

  createdAt: number;
  updatedAt: number;

  accessedAt: number;
  accessCount: number;
}

export interface SkillShelf {
  rows: SkillRow[];

  written: number;
  built: number;

  error: string;
}

export interface SkillRevision {
  name: string;

  version: number;

  action: "write" | "replace" | "forget";

  writeReason: string;

  sessionId: string;

  createdAt: number;

  description: string;

  body: string;
}

export interface SkillLink {
  from: string;
  to: string;

  kind: "declared" | "mention";

  dangling: boolean;
}

export interface SkillNeighbour {
  page: SkillRow;

  direction: "out" | "in";

  kind: SkillLink["kind"];
}

export interface SkillHit {
  row: SkillRow;
  snippet: string;
}

export type SkillOrigin = "build" | "written";

export type SkillTieKind = "declared" | "mention";

export interface SkillFigurePage {
  name: string;

  description: string;

  origin: SkillOrigin;

  plugin: string;

  reason: string;

  related: string[];

  snippet: string;

  version: number;
}

export interface SkillFigureEdge {
  from: string;
  to: string;

  kind: SkillTieKind;

  dangling: boolean;
}

export interface SkillsFigure {
  status: "ok" | "no-results" | "not-found" | "conflict" | "rejected";

  kind: "list" | "search" | "read" | "write" | "forget" | "graph";

  query: string;

  held: number;
  found: number;

  shipped: number;
  kept: number;

  pages: SkillFigurePage[];

  edges: SkillFigureEdge[];

  names: string[];

  links: number;
  dangling: number;

  version: number;

  error: string;
}

export const SKILL_TOOL_NAMES = [
  SKILLS_LIST_TOOL,
  SKILLS_SEARCH_TOOL,
  SKILLS_READ_TOOL,
  SKILLS_GRAPH_TOOL,
  SKILLS_WRITE_TOOL,
  SKILLS_FORGET_TOOL,
] as const;

export const isSkillsTool = (name: string): boolean =>
  (SKILL_TOOL_NAMES as readonly string[]).includes(name);
