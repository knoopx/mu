import type { AnswerStatus } from "../core/lib/agent/toolDetails";

export type ModelSort =
  | "downloads"
  | "likes"
  | "trending"
  | "created"
  | "modified";

export interface ModelHit {
  name: string;
  author: string;
  downloads: number;
  likes: number;

  pipeline: string;

  library: string;

  tags: string[];
  createdAt: string;
  gated: boolean;
  url: string;
}

export interface ModelFile {
  name: string;
  size: number;
}

export interface ModelVariant {
  label: string;
  size: number;
  shards: number;
}

export interface ModelDetail {
  name: string;
  author: string;
  pipeline: string;
  library: string;
  license: string;

  gated: string;
  private: boolean;
  downloads: number;
  likes: number;

  parameters: number;

  weightBytes: number;

  largestVariantBytes: number;

  storageBytes: number;
  architecture: string;
  contextLength: number;

  variants: ModelVariant[];
  variantsOmitted: number;
  files: ModelFile[];

  weightCount: number;

  fileCount: number;
  filesOmitted: number;
  tags: string[];
  tagsOmitted: number;
  languages: string[];
  baseModels: string[];
  datasets: string[];

  papers: string[];
  spaces: number;
  createdAt: string;
  updatedAt: string;
  url: string;
}

export interface SearchFigure {
  status: AnswerStatus;
  query: string;
  sort: ModelSort;
  tag: string;
  hits: ModelHit[];
  notShown: number;
  error: string;
  elapsedMs: number;
  cached: boolean;
}

export interface DetailFigure {
  status: AnswerStatus;
  name: string;
  detail: ModelDetail | null;
  error: string;
  elapsedMs: number;
  cached: boolean;
}
