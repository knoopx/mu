import {
  REASON_MAX,
  RELATED_LIMIT,
  SKILL_BODY_MAX,
  SUMMARY_MAX,
} from "../constants";
import type { SkillRow } from "../types";

export interface SkillWrite {
  name: string;
  description: string;
  body: string;

  reason: string;

  related?: string[];

  overwrite?: boolean;

  version?: number;
}

export type WritePlan =
  | {
      status: "insert";
      name: string;
      description: string;
      body: string;
      reason: string;
      related: string[];
    }
  | {
      status: "replace";
      name: string;
      description: string;
      body: string;
      reason: string;
      related: string[];

      expected: number;
    }
  | { status: "rejected"; name: string; error: string }
  | {
      status: "conflict";
      name: string;
      why: string;

      current: SkillRow | null;
    };

export const slugOf = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const relatedOf = (
  names: readonly string[] | undefined,
  self: string,
): string[] => {
  const seen = new Set<string>();
  for (const given of names ?? []) {
    const name = slugOf(given ?? "");
    if (name === "" || name === self) continue;
    seen.add(name);
  }
  return [...seen];
};

const namedVersion = (version: number | undefined): number | null =>
  typeof version === "number" && Number.isFinite(version)
    ? Math.trunc(version)
    : null;

export function planOf(
  write: SkillWrite,
  existing: SkillRow | null,
): WritePlan {
  const name = slugOf(write.name ?? "");
  if (name === "")
    return {
      status: "rejected",
      name: "",
      error:
        "a skill needs a name of lower-case letters, digits, dots, underscores or dashes — it is what every later read asks for",
    };

  const description = (write.description ?? "")
    .trim()
    .replace(/\s*\n\s*/g, " ");
  if (description === "")
    return {
      status: "rejected",
      name,
      error:
        "a skill needs one line saying when to read it — the index shows that line and nothing else, and a page whose line says nothing is a page that never gets opened",
    };
  if (description.length > SUMMARY_MAX)
    return {
      status: "rejected",
      name,
      error: `the line for "${name}" runs ${String(description.length)} characters; the index has room for ${String(
        SUMMARY_MAX,
      )}, and a line that long is a paragraph rather than a routing test`,
    };

  const body = (write.body ?? "").trim();
  if (body === "")
    return {
      status: "rejected",
      name,
      error: `the skill "${name}" has no body — a name in an index with nothing behind it is a promise nobody can keep`,
    };
  if (body.length > SKILL_BODY_MAX)
    return {
      status: "rejected",
      name,
      error: `the skill "${name}" runs ${String(body.length)} characters, and a body longer than ${String(
        SKILL_BODY_MAX,
      )} is a document rather than instructions`,
    };

  const reason = (write.reason ?? "").trim().replace(/\s*\n\s*/g, " ");
  if (reason === "")
    return {
      status: "rejected",
      name,
      error:
        "a skill owes a reason: the sentence saying why keeping this saves the next conversation the work. It is printed beside the page",
    };
  if (reason.length > REASON_MAX)
    return {
      status: "rejected",
      name,
      error: `the reason for "${name}" runs ${String(reason.length)} characters; ${String(
        REASON_MAX,
      )} is what a reason gets`,
    };

  const related = relatedOf(write.related, name);
  if (related.length > RELATED_LIMIT)
    return {
      status: "rejected",
      name,
      error: `"${name}" names ${String(related.length)} related pages; ${String(
        RELATED_LIMIT,
      )} is what a page gets, and a page that points at everything points at nothing`,
    };

  if (existing === null)
    return {
      status: "insert",
      name,
      description,
      body,
      reason,
      related,
    };

  if (existing.origin === "build")
    return {
      status: "conflict",
      name,
      current: existing,
      why: `"${name}" is a page this build ships, written in ${existing.plugin}'s own code. It is not stored, so it cannot be replaced — a page here would be shadowed on every read and never reached. Name this one something else, or correct the plugin.`,
    };

  if (write.overwrite !== true)
    return {
      status: "conflict",
      name,
      current: existing,
      why: `"${name}" is already kept (v${String(existing.version)}: ${existing.description}). Read it with \`skills-read\`, then send the write again with overwrite: true if you mean to replace it.`,
    };

  const expected = namedVersion(write.version);
  if (expected !== null && expected !== existing.version)
    return {
      status: "conflict",
      name,
      current: existing,
      why: `"${name}" is now at v${String(existing.version)}, not the v${String(expected)} you read. Someone else changed it since. Read it again before you overwrite it.`,
    };

  return {
    status: "replace",
    name,
    description,
    body,
    reason,
    related,
    expected: expected ?? existing.version,
  };
}
