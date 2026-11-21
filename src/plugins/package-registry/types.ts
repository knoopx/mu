import type { AnswerStatus } from "../core/lib/agent/toolDetails";
export type RegistrySource = "npm" | "pypi";

export interface PackageHit {
  name: string;
  version: string;
  description: string;

  publishedAt: string;

  publisher: string;

  score: number;

  url: string;
}

export interface PackageRelease {
  version: string;
  publishedAt: string;

  files: string;

  size: number;
}

export interface PackageDependency {
  name: string;
  range: string;
}

export interface PackageDetail {
  source: RegistrySource;
  name: string;

  version: string;
  latest: string;
  summary: string;
  license: string;

  requires: string;
  homepage: string;
  repository: string;
  documentation: string;
  keywords: string[];
  classifiers: string[];
  classifiersOmitted: number;
  dependencies: PackageDependency[];
  dependenciesOmitted: number;
  releases: PackageRelease[];

  releaseCount: number;

  sizeBytes: number;
  maintainers: string[];
  publishedAt: string;
  updatedAt: string;
  readme: string;
  readmeTruncated: boolean;

  downloads: number;
}

export interface SearchFigure {
  status: AnswerStatus;
  source: RegistrySource;
  query: string;
  hits: PackageHit[];
  shown: number;
  notShown: number;

  total: number;
  error: string;
  elapsedMs: number;
  cached: boolean;
}

export interface DetailFigure {
  status: AnswerStatus;
  source: RegistrySource;
  name: string;
  version: string;
  detail: PackageDetail | null;
  error: string;
  elapsedMs: number;
  cached: boolean;
}
