import type { Lens, LensInput } from "../../core/lib/lenses/types";
import { counted, countedAs, partsLine } from "../../core/lib/agent/toolText";
import { MAX_LENS_ROWS } from "../../core/lib/lenses/budgets";
import { commandWordsOf } from "../../core/lib/lenses/command";
import {
  findingOf,
  findingToneOf,
  severityTallyOf,
  type Finding,
} from "../../core/lib/lenses/findings";

type BlockFinding = Finding & { help: string[] };

const BLOCK_HEAD = /^(error|warning|note)(?:\[([A-Z]\w*)\])?: (?<message>.*)$/;

const BLOCK_AT = /^\s*--> (?<file>\S+?)(?::(\d+))?(?::(\d+))?$/;

const BLOCK_HELP = /^\s*(help|note|try)(?::|\s)(?<text>.*)$/;

const BLOCK_BODY = /^\s*(?:\||[0-9]+\s*\||\^|=)/;

const CHECKERS: readonly string[] = [
  "tsc",
  "eslint",
  "ruff",
  "mypy",
  "cargo",
  "rustc",
  "clang",
  "gcc",
  "biome",
  "oxlint",
];

const lineFinding = (line: string): BlockFinding | null => {
  const finding = findingOf(line);
  return finding === null ? null : { ...finding, help: [] };
};

function blockAt(input: LensInput): boolean {
  if (!BLOCK_HEAD.test(input.lines[0]?.trim() ?? "")) return false;
  return input.lines
    .slice(1, 6)
    .some((line) => BLOCK_AT.test(line) || BLOCK_BODY.test(line));
}

function readBlock(input: LensInput): {
  findings: BlockFinding[];
  consumed: number;
  folded: number;
} {
  const findings: BlockFinding[] = [];
  let folded = 0;
  let index = 0;

  while (index < input.lines.length) {
    const head = BLOCK_HEAD.exec((input.lines[index] ?? "").trim());
    const message = head?.groups?.["message"];
    if (head === null || message === undefined) break;

    const finding: BlockFinding = {
      file: "",
      line: 0,
      column: 0,
      endColumn: 0,
      place: "",
      code: head[2] ?? "",
      severity: head[1] ?? "",
      message,
      help: [],
    };
    index += 1;

    while (index < input.lines.length) {
      const line = input.lines[index] ?? "";
      if (BLOCK_HEAD.test(line.trim())) break;
      const at = BLOCK_AT.exec(line);
      if (at?.groups !== undefined) {
        if (finding.place !== "") folded += 1;
        else {
          finding.file = at.groups["file"] ?? "";
          finding.line = Number(at[2] ?? 0);
          finding.column = Number(at[3] ?? 0);
          finding.place = [finding.file, at[2], at[3]]
            .filter((part) => part !== undefined && part !== "")
            .join(":");
        }
        index += 1;
        continue;
      }

      const help = BLOCK_HELP.exec(line);
      const text = help?.groups?.["text"];
      if (text !== undefined) finding.help.push(`help: ${text.trim()}`);
      else if (line.trim() !== "") folded += 1;
      index += 1;
    }
    findings.push(finding);
  }

  return { findings, consumed: index, folded };
}

const checked = (input: LensInput): boolean =>
  commandWordsOf(input.shape).some(
    (word) =>
      CHECKERS.includes(word) ||
      CHECKERS.includes((word.split(" ").pop() ?? "").toLowerCase()),
  );

export const diagnosticsLens: Lens = {
  id: "diagnostics",
  name: "findings",

  rank: 40,

  match(input) {
    const first = input.lines[0]?.trim() ?? "";
    const single = lineFinding(first) !== null;
    const block = blockAt(input);
    if (!single && !block) return 0;

    if (block) {
      const base = 0.7;
      return checked(input) ? Math.min(0.9, base + 0.15) : base;
    }

    let hits = 0;
    for (const line of input.lines.slice(0, 24)) {
      if (line.trim() === "") continue;
      if (lineFinding(line) !== null) hits += 1;
    }
    const share =
      hits /
      Math.max(
        1,
        input.lines.slice(0, 24).filter((line) => line.trim() !== "").length,
      );
    const base = 0.45 + Math.min(0.35, share * 0.4);
    return checked(input) ? Math.min(0.9, base + 0.15) : base;
  },

  read(input) {
    const blocks = blockAt(input);
    const findings: BlockFinding[] = [];
    let folded = 0;
    let end = 0;

    if (blocks) {
      const read = readBlock(input);
      findings.push(...read.findings);
      folded = read.folded;
      end = read.consumed;
    } else {
      while (end < input.lines.length) {
        const line = input.lines[end] ?? "";
        if (line.trim() === "") {
          end += 1;
          continue;
        }
        const finding = lineFinding(line);
        if (finding === null) break;
        findings.push(finding);
        end += 1;
      }
    }
    if (findings.length === 0) return null;

    const { counts, stated, unstated } = severityTallyOf(findings);

    const errors = counts.get("error") ?? 0;
    const warnings = counts.get("warning") ?? 0;
    const files = new Set(findings.map((finding) => finding.file)).size;
    const hidden = Math.max(0, findings.length - MAX_LENS_ROWS);

    return {
      caption: partsLine(
        ...stated,
        unstated === 0 ? "" : countedAs(unstated, "finding", "findings"),
        files === 0 ? "" : counted(files, "file"),
        folded === 0 ? "" : `${String(folded)} snippet lines folded`,
      ),
      blocks: [
        {
          kind: "rows",
          rows: findings.slice(0, MAX_LENS_ROWS).map((finding, index) => {
            const tone = findingToneOf(finding.severity);
            return {
              key: `${finding.severity}-${finding.place}-${String(index)}`,

              primary: finding.message,
              secondary: finding.place,
              badge: finding.severity,

              file: { path: finding.file, line: finding.line },
              ...(tone === null ? {} : { tone }),
              members: finding.help,
            };
          }),
          hidden,
        },
      ],
      consumed: end,
      folded: folded === 0 ? undefined : folded,

      ...(errors > 0 ? { tone: "bad" as const } : {}),
      ...(errors === 0 && warnings > 0 ? { tone: "warn" as const } : {}),
    };
  },
};
