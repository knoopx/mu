import type { Lens } from "../../../core/lib/lenses/types";
import { MAX_LENS_ROWS } from "../../../core/lib/lenses/budgets";
import { countedAs, partsLine } from "../../../core/lib/agent/toolText";
import type {
  ToolPaintRow,
  ToolRowTone,
} from "../../../core/lib/ui/toolRowPaint";

const VERDICTS: Readonly<Record<string, { badge: string; tone: ToolRowTone }>> =
  {
    yes: { badge: "ok", tone: "ok" },
    y: { badge: "ok", tone: "ok" },
    true: { badge: "ok", tone: "ok" },
    ok: { badge: "ok", tone: "ok" },
    okay: { badge: "ok", tone: "ok" },
    pass: { badge: "ok", tone: "ok" },
    passed: { badge: "ok", tone: "ok" },
    found: { badge: "ok", tone: "ok" },
    present: { badge: "ok", tone: "ok" },
    available: { badge: "ok", tone: "ok" },
    enabled: { badge: "ok", tone: "ok" },
    active: { badge: "ok", tone: "ok" },
    set: { badge: "ok", tone: "ok" },
    done: { badge: "ok", tone: "ok" },
    "\u2713": { badge: "ok", tone: "ok" },
    "\u2714": { badge: "ok", tone: "ok" },
    "\u2705": { badge: "ok", tone: "ok" },

    no: { badge: "no", tone: "warn" },
    n: { badge: "no", tone: "warn" },
    false: { badge: "no", tone: "warn" },
    missing: { badge: "no", tone: "warn" },
    absent: { badge: "no", tone: "warn" },
    unavailable: { badge: "no", tone: "warn" },
    disabled: { badge: "no", tone: "warn" },
    inactive: { badge: "no", tone: "warn" },
    unset: { badge: "no", tone: "warn" },
    "\u2717": { badge: "no", tone: "warn" },
    "\u2718": { badge: "no", tone: "warn" },
    "\u00d7": { badge: "no", tone: "warn" },

    fail: { badge: "error", tone: "bad" },
    failed: { badge: "error", tone: "bad" },
    error: { badge: "error", tone: "bad" },
    errors: { badge: "error", tone: "bad" },
    unsupported: { badge: "error", tone: "bad" },
    blocked: { badge: "error", tone: "bad" },
    denied: { badge: "error", tone: "bad" },
    timeout: { badge: "error", tone: "bad" },

    pending: { badge: "pending", tone: "warn" },
    unknown: { badge: "pending", tone: "warn" },
    "n/a": { badge: "pending", tone: "warn" },
    na: { badge: "pending", tone: "warn" },
  };

const MIN_CHECK_ROWS = 3;

const MIN_CHECK_SHARE = 0.7;

const TABLE_PADDING = /\s\s+|\t/;

interface Pair {
  name: string;
  state: string;

  at: number;
}

function pairOf(line: string): Pair | null {
  const match = /(\s+)(\S+)$/.exec(line);
  if (match === null) return null;
  const gap = match[1] ?? "";
  const state = match[2] ?? "";
  if (gap.length < 2 && !gap.includes("\t")) return null;
  if (VERDICTS[state.toLowerCase()] === undefined) return null;
  const at = (match.index ?? 0) + gap.length;
  const name = line.slice(0, at).trim();
  if (name === "") return null;
  // A name carrying the table's own padding is not one name but a row: the words
  // before the verdict are columns of their own, with a header above them. Such a
  // run is a table, and a table is drawn as a grid that keeps every column, which
  // is more than a badge on the last word of the line can say.
  if (TABLE_PADDING.test(name)) return null;
  return { name, state, at };
}

function checkOf(lines: readonly string[]): {
  pairs: Pair[];
  consumed: number;
} {
  const pairs: Pair[] = [];
  let consumed = 0;

  for (const line of lines) {
    if (line.trim() === "") {
      if (pairs.length === 0) break;
      consumed += 1;
      continue;
    }
    const pair = pairOf(line);
    if (pair === null) break;
    if (pairs.length > 0 && pair.at !== (pairs[0]?.at ?? 0)) break;
    pairs.push(pair);
    consumed += 1;
  }

  return { pairs, consumed };
}

const consideredOf = (lines: readonly string[]): number =>
  lines.filter((line) => line.trim() !== "").slice(0, 40).length;

const ORDER: readonly string[] = ["error", "no", "pending", "ok"];

const RANK: Readonly<Partial<Record<ToolRowTone, number>>> = {
  bad: 0,
  warn: 1,
  ok: 2,
  neutral: 3,
  accent: 4,
};

const worstOf = (
  tones: readonly (ToolRowTone | undefined)[],
): ToolRowTone | undefined => {
  let worst: ToolRowTone | undefined;
  for (const tone of tones) {
    if (tone === undefined) continue;
    if (worst === undefined || (RANK[tone] ?? 9) < (RANK[worst] ?? 9))
      worst = tone as ToolRowTone;
  }
  return worst;
};

export const checklistLens: Lens = {
  id: "checklist",
  name: "checklist",

  rank: 110,

  match(input) {
    const { pairs } = checkOf(input.lines);
    if (pairs.length < MIN_CHECK_ROWS) return 0;

    const considered = consideredOf(input.lines);
    const share = pairs.length / Math.max(1, considered);
    if (share < MIN_CHECK_SHARE) return 0;

    const states = new Set(
      pairs.map((pair) => VERDICTS[pair.state.toLowerCase()]?.badge),
    );
    const mixed = states.size > 1 ? 0.1 : 0;
    return Math.min(0.95, 0.5 + share * 0.2 + 0.15 + mixed);
  },

  read(input) {
    const { pairs, consumed } = checkOf(input.lines);
    if (pairs.length < MIN_CHECK_ROWS) return null;

    const rows: ToolPaintRow[] = pairs
      .slice(0, MAX_LENS_ROWS)
      .map((pair, index) => ({
        key: `${pair.name}-${String(index)}`,
        primary: pair.name,
        secondary: "",
        badge: VERDICTS[pair.state.toLowerCase()]?.badge ?? "",
      }));

    const counts = new Map<string, number>();
    for (const pair of pairs) {
      const badge = VERDICTS[pair.state.toLowerCase()]?.badge ?? "";
      counts.set(badge, (counts.get(badge) ?? 0) + 1);
    }

    const worst = worstOf(
      pairs.map((pair) => VERDICTS[pair.state.toLowerCase()]?.tone),
    );

    const hidden = Math.max(0, pairs.length - MAX_LENS_ROWS);

    return {
      caption: partsLine(
        countedAs(pairs.length, "name", "names"),

        ...ORDER.filter((badge) => (counts.get(badge) ?? 0) > 0).map(
          (badge) => `${String(counts.get(badge) ?? 0)} ${badge}`,
        ),
      ),
      blocks: [{ kind: "rows", rows, hidden }],
      consumed,
      ...(worst === undefined || worst === "ok" || worst === "neutral"
        ? {}
        : { tone: worst }),
    };
  },
};
