import { PATCH_CONTEXT as CONTEXT } from "../../core/lib/agent/patchView";
import type { MemorySnapshot } from "../types";

const ALIGN_LIMIT = 900;

type Move = "keep" | "del" | "add";

export interface RecordChange {
  patch: string;

  added: number;

  removed: number;

  unchanged: boolean;

  wholesale: boolean;
}

export const snapshotTextOf = (snapshot: MemorySnapshot): string =>
  `${snapshot.summary}\n\n${snapshot.details}`;

const linesOf = (snapshot: MemorySnapshot): string[] =>
  snapshotTextOf(snapshot).replace(/\r\n?/g, "\n").split("\n");

function commonTail(a: readonly string[], b: readonly string[]): Uint32Array {
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] =
        a[i] === b[j]
          ? (table[(i + 1) * width + j + 1] as number) + 1
          : Math.max(
              table[(i + 1) * width + j] as number,
              table[i * width + j + 1] as number,
            );
    }
  }
  return table;
}

function movesOf(a: readonly string[], b: readonly string[]): Move[] {
  const width = b.length + 1;
  const table = commonTail(a, b);
  const moves: Move[] = [];

  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      moves.push("keep");
      i++;
      j++;
    } else if (
      (table[(i + 1) * width + j] as number) >=
      (table[i * width + j + 1] as number)
    ) {
      moves.push("del");
      i++;
    } else {
      moves.push("add");
      j++;
    }
  }
  while (i < a.length) {
    moves.push("del");
    i++;
  }
  while (j < b.length) {
    moves.push("add");
    j++;
  }
  return moves;
}

const rangeOf = (start: number, count: number): string =>
  count === 0
    ? `${String(Math.max(0, start - 1))},0`
    : count === 1
      ? String(start)
      : `${String(start)},${String(count)}`;

function hunksOf(
  a: readonly string[],
  b: readonly string[],
  moves: readonly Move[],
): string[] {
  const changed = moves
    .map((move, at) => (move === "keep" ? -1 : at))
    .filter((at) => at >= 0);
  if (changed.length === 0) return [];

  const runs: [number, number][] = [];
  for (const at of changed) {
    const from = Math.max(0, at - CONTEXT);
    const to = Math.min(moves.length - 1, at + CONTEXT);
    const last = runs[runs.length - 1];
    if (last !== undefined && from <= last[1] + 1) last[1] = to;
    else runs.push([from, to]);
  }

  const rows: { move: Move; text: string }[] = [];
  let old = 0;
  let next = 0;
  for (const move of moves) {
    if (move === "keep") {
      rows.push({ move, text: a[old] as string });
      old++;
      next++;
    } else if (move === "del") {
      rows.push({ move, text: a[old] as string });
      old++;
    } else {
      rows.push({ move, text: b[next] as string });
      next++;
    }
  }

  const out: string[] = [];

  const lead = (limit: number): [number, number] => {
    let old = 1;
    let next = 1;
    for (let k = 0; k < limit; k++) {
      const move = moves[k];
      if (move === "keep" || move === "del") old++;
      if (move === "keep" || move === "add") next++;
    }
    return [old, next];
  };

  for (const [from, to] of runs) {
    const [oldStart, newStart] = lead(from);
    let oldCount = 0;
    let newCount = 0;
    for (let k = from; k <= to; k++) {
      const move = moves[k];
      if (move === "keep" || move === "del") oldCount++;
      if (move === "keep" || move === "add") newCount++;
    }
    out.push(
      `@@ -${rangeOf(oldStart, oldCount)} +${rangeOf(newStart, newCount)} @@`,
    );
    for (let k = from; k <= to; k++) {
      const row = rows[k] as { move: Move; text: string };
      const mark = row.move === "add" ? "+" : row.move === "del" ? "-" : " ";
      out.push(`${mark}${row.text}`);
    }
  }
  return out;
}

export function recordChangeOf(
  from: MemorySnapshot | null,
  to: MemorySnapshot,
): RecordChange {
  const name = `${to.name}.md`;
  const next = linesOf(to);
  const prior = from === null ? [] : linesOf(from);

  const wholesale =
    prior.length > 0 &&
    (next.length > ALIGN_LIMIT || prior.length > ALIGN_LIMIT);

  if (wholesale) {
    const rows = [
      ...prior.map((line) => `-${line}`),
      ...next.map((line) => `+${line}`),
    ];
    return {
      patch: [
        `--- ${prior.length === 0 ? "/dev/null" : `a/${name}`}`,
        `+++ b/${name}`,
        `@@ -${rangeOf(1, prior.length)} +${rangeOf(1, next.length)} @@`,
        ...rows,
      ].join("\n"),
      added: next.length,
      removed: prior.length,
      unchanged: prior.length === 0 && next.length === 0,
      wholesale: true,
    };
  }

  const moves = movesOf(prior, next);
  const removed = moves.filter((move) => move === "del").length;
  const grown = moves.filter((move) => move === "add").length;
  const hunks = hunksOf(prior, next, moves);

  if (hunks.length === 0)
    return {
      patch: "",
      added: 0,
      removed: 0,
      unchanged: true,
      wholesale: false,
    };

  return {
    patch: [
      `--- ${prior.length === 0 ? "/dev/null" : `a/${name}`}`,
      `+++ b/${name}`,
      ...hunks,
    ].join("\n"),
    added: grown,
    removed,
    unchanged: false,
    wholesale: false,
  };
}
