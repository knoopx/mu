import { countedAs } from "../../core/lib/agent/toolText";
import {
  INDEX_MAX_CHARS,
  INDEX_SKILL_MAX,
  KNOWN_NAMES_MAX,
  NEIGHBOURS_SHOWN,
  SKILL_BODY_MAX,
} from "../constants";
import { linksOf, neighbourhoodOf } from "./links";
import type { ForgetResult, WriteResult } from "./store";
import type {
  SkillHit,
  SkillLink,
  SkillNeighbour,
  SkillRow,
  SkillShelf,
} from "../types";

export interface SkillIndex {
  text: string;

  held: number;
  shown: number;

  error: string;
}

export function indexOf(shelf: SkillShelf): SkillIndex {
  const rows = shelf.rows;
  if (rows.length === 0)
    return { text: "", held: 0, shown: 0, error: shelf.error };

  const head =
    "This session carries skills: short sets of instructions for one kind of task each. The name and the line " +
    "below are all they show; when a task matches one, read it with `skills-read` before you " +
    "start, and read none of them when none matches. When no line matches but the build may hold " +
    "the skill for it, `skills-search` looks inside the bodies.";

  const lines: string[] = [];

  const open = `${head}\n\n<skills>\n`;
  const close = "\n</skills>";
  const room = INDEX_MAX_CHARS - open.length - close.length;
  let used = 0;

  for (const row of rows) {
    if (lines.length >= INDEX_SKILL_MAX) break;
    const line = `  <skill><name>${esc(row.name)}</name><description>${esc(
      row.description,
    )}</description></skill>`;
    const cost = used === 0 ? line.length : line.length + 1;
    if (used + cost > room) break;
    used += cost;
    lines.push(line);
  }

  return {
    text: `${open}${lines.join("\n")}${close}`,
    held: rows.length,
    shown: lines.length,
    error: "",
  };
}

export const listedRows = (shelf: SkillShelf, query: string): SkillRow[] => {
  const asked = query.trim().toLowerCase();
  return asked === ""
    ? shelf.rows
    : shelf.rows.filter(
        (row) =>
          row.name.includes(asked) ||
          row.description.toLowerCase().includes(asked),
      );
};

export function graphAnswerOf(shelf: SkillShelf, name = ""): string {
  if (shelf.rows.length === 0)
    return shelf.error === ""
      ? "this session carries no skill, so there is nothing to connect."
      : shelf.error;

  const links = linksOf(shelf.rows);
  const dangling = [
    ...new Set(links.filter((link) => link.dangling).map((link) => link.to)),
  ];
  const tied = links.filter((link) => !link.dangling);

  if (name !== "") {
    const page = shelf.rows.find((row) => row.name === name);
    if (page === undefined)
      return [
        `no skill is named "${name}" — it holds ${shelf.rows
          .slice(0, KNOWN_NAMES_MAX)
          .map((row) => row.name)
          .join(", ")}${shelf.rows.length > KNOWN_NAMES_MAX ? ", …" : ""}.`,
      ].join("\n");
    const neighbours = neighbourhoodOf(page, shelf.rows);
    const outbound = page.related.filter((target) => dangling.includes(target));
    return [
      `the pages read with ${name} — ${String(neighbours.length)} step${
        neighbours.length === 1 ? "" : "s"
      } away:`,
      ...neighbours.map(neighbourLineOf),
      ...(outbound.length === 0
        ? []
        : [
            `${name} names ${outbound.join(", ")}, which this session does not carry — the skill it points at was dropped, or never written`,
          ]),
      neighbours.length === 0
        ? "no skill names this skill, and it names none: it stands alone."
        : "Read one with `skills-read` by its name.",
    ].join("\n");
  }

  const withEdges = shelf.rows.filter(
    (row) =>
      row.related.length > 0 || tied.some((link) => link.to === row.name),
  );
  const heads = withEdges.slice(0, INDEX_SKILL_MAX).map((row) => {
    const out = tied.filter((link) => link.from === row.name);
    const back = tied.filter((link) => link.to === row.name).length;
    return `  ${row.name} → ${
      out.length === 0
        ? "(names nothing)"
        : out
            .map(
              (link) =>
                `${link.to}${link.kind === "mention" ? " (named in the text)" : ""}`,
            )
            .join(", ")
    }${back === 0 ? "" : ` · named by ${String(back)}`}`;
  });

  return [
    `the skills graph — ${String(shelf.rows.length)} pages, ${String(
      tied.length,
    )} relations${dangling.length === 0 ? "" : `, ${String(dangling.length)} pointing at a skill this session does not carry`}:`,
    ...heads,
    ...(withEdges.length > heads.length
      ? [
          `… ${String(withEdges.length - heads.length)} more pages hold relations this did not print.`,
        ]
      : []),
    ...(dangling.length === 0
      ? []
      : [
          `dangling: ${dangling.join(", ")} — a skill still points there, and the skill pointed at is gone.`,
        ]),
    `One skill's own corner: \`skills-graph <name>\`.`,
  ].join("\n");
}

export function listAnswerOf(shelf: SkillShelf, query: string): string {
  const rows = listedRows(shelf, query);

  if (rows.length === 0)
    return [
      shelf.rows.length === 0
        ? shelf.error === ""
          ? "this session carries no skill."
          : shelf.error
        : `no skill has a name or a line holding "${query}".`,
      shelf.rows.length === 0
        ? "A plugin ships one in its own code; `skills-write` keeps one this session worked out."
        : "A word inside a skill is not searched here: `skills-search` does that.",
    ].join("\n");

  const cut =
    rows.length === shelf.rows.length
      ? ""
      : ` of ${String(shelf.rows.length)} on the shelf`;

  return [
    `${countedAs(rows.length, "skill", "skills")} in this session${cut}:`,
    ...rows.map(lineOf),
    "Read one with `skills-read` by its name; keep a new one with `skills-write`.",
  ].join("\n");
}

export function searchAnswerOf(
  shelf: SkillShelf,
  query: string,
  found: { hits: SkillHit[]; total: number; built: number; stored: number },
): string {
  if (found.hits.length === 0)
    return [
      `no skill in this session holds those words${
        shelf.rows.length === 0 ? " — this session carries no skill" : ""
      }.`,
      "`skills-list` prints every name and the line each one claims.",
    ].join("\n");

  const built = found.hits.filter((hit) => hit.row.origin === "build");
  const written = found.hits.filter((hit) => hit.row.origin === "written");
  const left = found.total - found.hits.length;

  return [
    `${countedAs(found.hits.length, "skill", "skills")} for "${query}"${
      left > 0 ? ` (${String(left)} not printed)` : ""
    }:`,
    ...[...built.map(hitLineOf), ...written.map(hitLineOf)],
    left > 0
      ? "Ask again with a narrower query, or `skills-list` for the whole list."
      : "",
    "Read one whole with `skills-read` by its name.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

const neighbourLineOf = (neighbour: SkillNeighbour): string =>
  `${neighbour.direction === "out" ? "→" : "←"} ${neighbour.page.name}${
    neighbour.kind === "mention" ? " (named in the text)" : ""
  }`;

export function readAnswerOf(
  row: SkillRow,
  neighbours: SkillNeighbour[] = [],
  dangling: string[] = [],
): string {
  const over = row.body.length > SKILL_BODY_MAX;
  const body = over ? row.body.slice(0, SKILL_BODY_MAX) : row.body;
  const shown = neighbours.slice(0, NEIGHBOURS_SHOWN);
  return [
    `${row.name} — ${row.description} (${whereOf(row)})`,
    row.reason === "" ? "" : `kept because: ${row.reason}`,
    shown.length === 0
      ? ""
      : `read with: ${shown.map(neighbourLineOf).join(", ")}${
          neighbours.length > shown.length
            ? ` and ${String(neighbours.length - shown.length)} more — \`skills-graph ${row.name}\``
            : ""
        }`,
    dangling.length === 0
      ? ""
      : `this skill names ${dangling.join(", ")}, which this session does not carry — the skill it points at was dropped, or never written`,
    neighbours.length === 0 && row.related.length === 0
      ? "no other skill names this skill, and it names none"
      : "",
    "",
    body.trimEnd(),
    over
      ? `\n… the body runs ${String(row.body.length)} characters and was cut at ${String(
          SKILL_BODY_MAX,
        )}.`
      : "",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

export function writeAnswerOf(outcome: WriteResult): string {
  if (outcome.status === "written")
    return [
      `skill "${outcome.name}" is kept at v${String(outcome.version)}.`,
      `\`skills-read ${outcome.name}\` opens it, and the next turn's index names it.`,
      "It is kept in the skill store beside the reason it was written for; `skills-forget` drops it.",
    ].join("\n");

  if (outcome.status === "conflict")
    return [
      `not written — ${outcome.why}`,
      outcome.current === null
        ? ""
        : `It stands at v${String(outcome.current.version)}: ${outcome.current.description}`,
    ]
      .filter((line) => line !== "")
      .join("\n");

  return `refused — ${outcome.error}`;
}

export function forgetAnswerOf(outcome: ForgetResult): string {
  if (outcome.status === "forgotten")
    return `skill "${outcome.name}" is gone — its body and its reason are gone from every read. The store keeps its versions, each holding the text it carried then.`;

  if (outcome.status === "not-found")
    return [
      `no stored skill named "${outcome.name}".`,
      outcome.names.length === 0
        ? "This store holds no written skill at all."
        : `It carries: ${outcome.names.slice(0, KNOWN_NAMES_MAX).join(", ")}.`,
    ].join("\n");

  if (outcome.status === "conflict") return `not forgotten — ${outcome.why}`;
  return `refused — ${outcome.error}`;
}

export const notFoundOf = (name: string, names: readonly string[]): string =>
  names.length === 0
    ? `no skill named "${name}" is in this session, and nothing else is either.`
    : `no skill named "${name}" is in this session. It carries: ${names.join(", ")}.`;

export const whereOf = (row: SkillRow): string =>
  row.origin === "build"
    ? `this page comes with the build`
    : `kept in the store, v${String(row.version)}`;

const lineOf = (row: SkillRow): string =>
  [
    `  ${row.name} — ${row.description}`,
    row.origin === "build"
      ? ""
      : `  [v${String(row.version)}${row.reason === "" ? "" : ` · ${clipped(row.reason)}`}]`,
  ].join(" ");

const hitLineOf = (hit: SkillHit): string =>
  [
    `  ${hit.row.name} — ${hit.row.description}${
      hit.row.origin === "build" ? "" : `  [v${String(hit.row.version)}]`
    }`,
    hit.snippet === "" ? "" : `    … ${oneLineOf(hit.snippet)}`,
  ]
    .filter((line) => line !== "")
    .join("\n");

const clipped = (text: string): string =>
  text.length <= 110 ? text : `${text.slice(0, 110).trimEnd()}…`;

const oneLineOf = (text: string): string => text.replace(/\s+/g, " ").trim();

const esc = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
