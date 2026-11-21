import type { IconName } from "adwaita-gpuix";

const GLYPH_OF_LABEL: Readonly<Record<string, IconName>> = {
  language: "code",
  stars: "star",
  forks: "fork-right",
  "open issues": "radio-button-checked",
  "last push": "cloud-upload",
  author: "person",
  "authored by": "person",
  "opened by": "person",
  account: "badge",
  repositories: "code",
  followers: "group",
  following: "person-add",

  created: "schedule",
  closed: "schedule",
  merged: "schedule",
  published: "schedule",

  branches: "merge-type",
  commits: "commit",
  labels: "label",
  replies: "chat",
  assets: "attachment",

  rev: "commit",
  commit: "commit",
  change: "change-history",
  revisions: "history",
  bookmark: "bookmark",
  path: "description",
  file: "description",
  files: "description",
  lines: "notes",

  points: "scatter-plot",
  series: "show-chart",
  range: "linear-scale",
  peak: "trending-up",

  tree: "account-tree",
  folders: "folder",
  leaves: "eco",
  depth: "layers",
  moved: "difference",

  canvas: "crop-free",
  svg: "image",
  "drew in": "timer",

  scope: "folder",
  "scope filter": "filter-alt",
  cc: "speed",
  cyclomatic: "speed",
  cognitive: "psychology",

  "min risk": "warning",
  duplicated: "difference",
  groups: "category",
  functions: "functions",
  "files with clones": "content-copy",
  "entry point": "login",
  "entry points": "login",
  imports: "input",
  "read by": "link",
  reachable: "route",
  "in graph": "hub",

  program: "widgets",

  rules: "shield",
  fixtures: "fact-check",

  engine: "analytics",
  grammars: "code",
};

export function chipGlyphOf(label: string): IconName | null {
  return GLYPH_OF_LABEL[label.trim().toLowerCase()] ?? null;
}
