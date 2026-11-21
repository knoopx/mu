import { bodyOf, blankCall, rankedRows, refused } from "../../call";
import type { GithubFound, GithubRowDraft } from "../../call";
import { MAX_BODY_CHARS } from "../../../constants";
import type {
  GithubBlank,
  GithubCall,
  GithubField,
  GithubKind,
} from "../../../types";
import { apiGet } from "../client";
import type { GithubReply } from "../client";
import {
  countsOf,
  dateOf,
  loginOf,
  numberOf,
  recordOf,
  stringOf,
  textOf,
} from "../record";
import { costsOf, needRepo, optionsOf, repoPath } from "./gate";
import type { GithubReadInput } from "./gate";

export async function numberedOf(
  input: GithubReadInput,
  kind: GithubKind,
): Promise<
  | { answer: GithubCall }
  | { blank: GithubBlank; reply: GithubReply; number: number }
> {
  const guard = needRepo(input, kind);
  if (guard.answer !== null) return { answer: guard.answer };

  const number = Math.max(1, Math.floor(numberOf(input.number)));
  const blank = blankCall(kind, { ...input, target: `#${String(number)}` });
  const endpoint = kind === "pr" ? "pulls" : "issues";
  const reply = await apiGet(
    `${repoPath(input.owner, input.repo)}/${endpoint}/${String(number)}`,
    optionsOf(input),
  );
  if (reply.status !== "ok")
    return { answer: refused(blank, reply.error, reply.status) };

  return { blank, reply, number };
}

export function sharedFields(
  record: Record<string, unknown>,
): (readonly [string, string])[] {
  return [
    ["title", textOf(record["title"])],
    ["author", loginOf(record["user"])],
    ["created", dateOf(record["created_at"])],
  ];
}

export function recordFound(
  reply: GithubReply,
  record: Record<string, unknown>,
  fields: GithubField[],
): GithubFound {
  const body = bodyOf(stringOf(record["body"]), MAX_BODY_CHARS);
  return {
    ...costsOf(reply),
    fields,
    body: body.body,
    bodyOmitted: body.omitted,
  };
}

export function foldRows(
  found: GithubFound,
  reply: GithubReply,
  listed: readonly GithubRowDraft[],
  cap: number,
  total = listed.length,
): GithubFound {
  const ranked = rankedRows(listed, cap);
  return {
    ...found,
    rows: ranked.rows,
    omitted: ranked.omitted,
    total,
    ms: (found.ms ?? 0) + reply.ms,
    cached: found.cached === true || reply.cached,
  };
}

export function fileRow(item: unknown): GithubRowDraft {
  const file = recordOf(item);
  return {
    name: stringOf(file["filename"]),
    detail: stringOf(file["previous_filename"]),
    state: stringOf(file["status"], "modified"),
    figure: countsOf(file["additions"], file["deletions"]),
  };
}
