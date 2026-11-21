import type { StatementKind } from "../types";

const READ_WORDS: readonly string[] = [
  "select",
  "with",
  "show",
  "describe",
  "desc",
  "explain",
  "summarize",
  "analyze",
  "values",
  "call",
  "from",

  "table",
];

const WRITE_WORDS: readonly string[] = [
  "create",
  "insert",
  "update",
  "delete",
  "drop",
  "alter",
  "truncate",
  "vacuum",
  "replace",
  "upsert",
  "merge",
  "copy",
  "attach",
  "detach",
  "install",
  "load",
  "set",
  "reset",
  "use",
  "begin",
  "commit",
  "rollback",
  "grant",
  "revoke",
  "checkpoint",
  "export",
  "import",
  "unload",
  "pragma",
  "prepare",
  "deallocate",
  "comment",
];

export function statementPartsOf(sql: string): string[] {
  const parts: string[] = [];
  let current = "";
  let quote = "";

  for (let at = 0; at < sql.length; at += 1) {
    const char = sql[at]!;

    if (quote !== "") {
      current += char;
      if (char === quote) quote = "";
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === "-" && sql[at + 1] === "-") {
      const breakAt = sql.indexOf("\n", at);
      if (breakAt < 0) break;
      at = breakAt;
      continue;
    }
    if (char === "/" && sql[at + 1] === "*") {
      const endAt = sql.indexOf("*/", at);
      if (endAt < 0) break;
      at = endAt + 1;
      continue;
    }
    if (char === ";") {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  parts.push(current);

  return parts.filter((part) => part.trim() !== "");
}

export function statementBodyOf(sql: string): string {
  let rest = sql.trim();
  for (;;) {
    if (rest.startsWith("--")) {
      const breakAt = rest.indexOf("\n");
      if (breakAt < 0) return "";
      rest = rest.slice(breakAt + 1).trimStart();
    } else if (rest.startsWith("/*")) {
      const endAt = rest.indexOf("*/");
      if (endAt < 0) return "";
      rest = rest.slice(endAt + 2).trimStart();
    } else if (rest.startsWith("(")) {
      rest = rest.slice(1).trimStart();
    } else {
      return rest;
    }
  }
}

const kindOfOne = (statement: string): StatementKind => {
  const word =
    /[A-Za-z_]+/.exec(statementBodyOf(statement))?.[0]?.toLowerCase() ?? "";
  if (word === "") return "other";
  if (READ_WORDS.includes(word)) return "read";
  return WRITE_WORDS.includes(word) ? "write" : "other";
};

export function statementKindOf(sql: string): StatementKind {
  const parts = statementPartsOf(sql);
  if (parts.length === 0) return "other";
  if (parts.some((part) => kindOfOne(part) === "write")) return "write";
  return kindOfOne(parts[0]!);
}
