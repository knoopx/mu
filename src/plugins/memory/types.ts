export type MemoryScope = "global" | "project";

export type BandFocus = "records" | "versions";

export type ReadScope = MemoryScope | "all";

export type MemoryKind =
  | "person"
  | "company"
  | "team"
  | "system"
  | "integration"
  | "meeting"
  | "initiative"
  | "preference"
  | "decision"
  | "procedure"
  | "skill"
  | "fact"
  | "episode"
  | "reference";

export interface MemoryLink {
  to: string;

  rel: string;
}

export interface MemoryAttribute {
  label: string;
  value: string;
}

export interface MemoryVersion {
  version: number;

  action: "create" | "update" | "forget";

  at: number;

  reason: string;

  sessionId: string;

  summary: string;
}

export type MemorySnapshot = Omit<Concept, "accessedAt" | "accessCount">;

export interface MemoryRevision extends MemoryVersion {
  snapshot: MemorySnapshot | null;
}

export interface Concept {
  name: string;

  kind: MemoryKind;

  scope: MemoryScope;

  projectId: string | null;

  summary: string;

  details: string;

  tags: string[];

  attributes: MemoryAttribute[];

  links: MemoryLink[];

  importance: number;

  version: number;

  createdAt: number;
  updatedAt: number;

  accessedAt: number;

  accessCount: number;

  sessionId: string;

  writeReason: string;
}

export interface ConceptHit {
  concept: Concept;

  score: number;

  matched: string[];
}

export interface ResolvedLink {
  from: string;
  to: string;
  rel: string;

  dangling: boolean;
}

export interface MemoryState {
  concepts: Concept[];

  loadedAt: number;

  error: string;

  refused: number;

  db: string;

  projectId: string;

  loaded: boolean;
}

// One record of a tie between two records, as the graph answers it.
export interface MemoryEdge {
  from: string;

  rel: string;

  to: string;

  dangling: boolean;
}

export interface MemoryFigure {
  status:
    | "ok"
    | "empty"
    | "not-found"
    | "no-results"
    | "conflict"
    | "rejected"
    | "failed";

  kind:
    | "catalog"
    | "search"
    | "get"
    | "add"
    | "update"
    | "forget"
    | "history"
    | "graph";

  scope: ReadScope;

  query: string;

  concepts: Concept[];

  total: number;

  held: number;

  links: number;

  version: number;

  versions: MemoryVersion[];

  edges: MemoryEdge[];

  error: string;

  reason: string;
}
