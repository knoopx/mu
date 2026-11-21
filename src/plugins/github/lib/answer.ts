import { blocks, tableOf } from "../../core/lib/agent/toolText";
import type { GithubCall } from "../types";
import { wordsOf } from "./kinds/vocabulary";

function scopeTable(call: GithubCall): string {
  const words = wordsOf(call.kind);
  const scope: Record<string, string> = {};
  if (call.repo !== "") scope["repo"] = call.repo;
  if (words.target !== "" && call.target !== "")
    scope[words.target] = call.target;
  if (call.ref !== "") scope["ref"] = call.ref;
  if (call.path !== "") scope["path"] = call.path;
  scope["status"] = call.status;
  return "";
}

const fieldsTable = (call: GithubCall): string =>
  tableOf(
    call.fields.map((field) => ({ field: field.label, value: field.value })),
  );

const rowsTable = (call: GithubCall): string => {
  const words = wordsOf(call.kind);
  return tableOf(call.rows.map((row) => words.columns(call, row)));
};

export function githubAnswerOf(call: GithubCall): string {
  const head = scopeTable(call);

  if (call.status === "failed" || call.status === "unsupported")
    return blocks(head, call.error);

  if (call.status === "binary")
    return blocks(head, call.error, fieldsTable(call));

  if (call.status === "empty")
    return blocks(head, wordsOf(call.kind).emptyNote(call));

  return blocks(head, fieldsTable(call), rowsTable(call), call.body);
}
