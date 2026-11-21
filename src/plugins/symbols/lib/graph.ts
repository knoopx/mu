import type { Edge, FileRecord, SymbolHit } from "../types";
import { resolveSpecifier } from "./resolve";

export function edgesOf(files: readonly FileRecord[]): Edge[] {
  const known = new Set(files.map((file) => file.path));
  const edges: Edge[] = [];
  for (const file of files) {
    for (const clause of file.imports) {
      const found = resolveSpecifier({
        from: file.path,
        specifier: clause.specifier,
        language: file.language,
        known,
      });
      edges.push({
        from: file.path,
        to: found.path,
        specifier: clause.specifier,
        names: clause.names,
        type_only: clause.type_only,
        resolved: found.path !== "",
      });
    }
  }
  return edges;
}

export interface FanFigures {
  in: number;
  out: number;
}

export function fanOf(edges: readonly Edge[], path: string): FanFigures {
  const inward = new Set<string>();
  const outward = new Set<string>();
  for (const edge of edges) {
    if (edge.to === path && edge.from !== path) inward.add(edge.from);
    if (edge.from === path && edge.to !== "" && edge.to !== path)
      outward.add(edge.to);
  }
  return { in: inward.size, out: outward.size };
}

export function edgesInto(edges: readonly Edge[], path: string): Edge[] {
  return edges.filter((edge) => edge.to === path && edge.from !== path);
}

export function edgesOutOf(edges: readonly Edge[], path: string): Edge[] {
  return edges.filter((edge) => edge.from === path && edge.resolved);
}

export function filesTouching(
  edges: readonly Edge[],
  files: readonly FileRecord[],
): Map<string, number> {
  const declared = new Map<string, Set<string>>();
  for (const file of files)
    for (const symbol of file.symbols) {
      const key = `${file.path}:${symbol.name}`;
      const set = declared.get(key) ?? new Set<string>();
      set.add(symbol.name);
      declared.set(key, set);
    }

  const counts = new Map<string, number>();
  for (const edge of edges) {
    if (!edge.resolved || edge.to === edge.from) continue;
    for (const name of edge.names) {
      if (name === "*" || name === "") continue;
      const key = `${edge.to}:${name}`;
      if (!declared.has(key)) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

export function hitsOf(
  files: readonly FileRecord[],
  edges: readonly Edge[],
): SymbolHit[] {
  const touching = filesTouching(edges, files);
  const hits: SymbolHit[] = [];
  for (const file of files)
    for (const symbol of file.symbols) {
      const key = `${file.path}:${symbol.kind}:${symbol.name}:${symbol.line}`;
      hits.push({
        key,
        path: file.path,
        symbol,
        files_touching: touching.get(`${file.path}:${symbol.name}`) ?? 0,
      });
    }
  return hits;
}

export function cycleThrough(edges: readonly Edge[], path: string): string[] {
  if (path === "") return [];
  const outward = new Map<string, string[]>();
  for (const edge of edges) {
    if (
      !edge.resolved ||
      edge.type_only ||
      edge.from === edge.to ||
      edge.to === ""
    )
      continue;
    const list = outward.get(edge.from) ?? [];
    if (!list.includes(edge.to)) list.push(edge.to);
    outward.set(edge.from, list);
  }

  const seen = new Set<string>();
  const walk = (from: string, trail: string[]): string[] | null => {
    for (const next of outward.get(from) ?? []) {
      if (next === path) return [...trail, next, path];
      if (seen.has(next) || trail.includes(next)) continue;
      seen.add(next);
      const found = walk(next, [...trail, next]);
      if (found !== null) return found;
    }
    return null;
  };
  return walk(path, [path]) ?? [];
}

export function couplingOf(
  files: readonly FileRecord[],
  edges: readonly Edge[],
): { path: string; fan: FanFigures }[] {
  const rows = files.map((file) => ({
    path: file.path,
    fan: fanOf(edges, file.path),
  }));
  rows.sort(
    (left, right) =>
      right.fan.in + right.fan.out - (left.fan.in + left.fan.out) ||
      left.path.localeCompare(right.path),
  );
  return rows;
}
