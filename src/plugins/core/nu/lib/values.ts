// The values that cross a `|`.
//
// These are Nushell's shapes in miniature: strings, numbers, booleans, nothing,
// ordered records and lists. There is no stream, no binary, no error value and
// no custom object — a command that wants one of those is a command nobody has
// written for this environment yet, and the refusal says so by name.
export interface NuList {
  kind: "list";
  items: NuValue[];
}

export interface NuRecord {
  kind: "record";
  entries: [string, NuValue][];
}

/** A cell path written as a value: `$.name`, `$.size.wide`. It is not a walk
 * yet — it is the walk stated, which is what `get` and `select` take, and what
 * `$row.name` hands a command that asks for a column. */
export interface NuCellPath {
  kind: "cellpath";
  steps: string[];
}
export interface NuClosure {
  kind: "closure";
  params: string[];
  // A closure body may reach a command that waits — a declared command asked for
  // an answer — so a body can come back as a promise.
  call: (args: NuValue[]) => NuValue | Promise<NuValue>;
}

export type NuValue =
  | string
  | number
  | boolean
  | null
  | NuList
  | NuRecord
  | NuClosure
  | NuCellPath;

/**
 * JSON-shaped JavaScript — what `JSON.parse` and a tool's structured answer
 * hand over — turned into the values that cross a `|`. Without this, a parsed
 * object is a foreign shape the rest of the interpreter reads as one opaque
 * thing, and `get` finds no columns in it.
 */
export function nuOf(value: unknown): NuValue {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
    return value;
  if (Array.isArray(value)) return listOf(value.map(nuOf));
  if (typeof value === "object")
    return recordOf(
      Object.entries(value as Record<string, unknown>).map(
        ([key, item]) => [key, nuOf(item)] as [string, NuValue],
      ),
    );
  return String(value);
}

export function listOf(items: NuValue[]): NuList {
  return { kind: "list", items };
}

export function recordOf(entries: [string, NuValue][]): NuRecord {
  return { kind: "record", entries };
}

export function isList(value: NuValue): value is NuList {
  return typeof value === "object" && value !== null && value.kind === "list";
}

export function isRecord(value: NuValue): value is NuRecord {
  return typeof value === "object" && value !== null && value.kind === "record";
}

export function cellPathOf(steps: string[]): NuCellPath {
  return { kind: "cellpath", steps };
}

export function isCellPath(value: NuValue): value is NuCellPath {
  return (
    typeof value === "object" && value !== null && value.kind === "cellpath"
  );
}

/** The words a path asks for, however it was written: `name.size` stands as text,
 * `$.name.size` as a path value. */
export function pathText(value: NuValue): string {
  return isCellPath(value) ? value.steps.join(".") : String(value);
}
export function isClosure(value: NuValue): value is NuClosure {
  return (
    typeof value === "object" && value !== null && value.kind === "closure"
  );
}

/** Every row of a value: a list is its items, a record is one row, nothing is none. */
export function rowsOf(value: NuValue): NuValue[] {
  if (isList(value)) return value.items;
  if (value === null) return [];
  return [value];
}

export function fieldOf(record: NuRecord, name: string): NuValue | undefined {
  for (const [key, value] of record.entries) if (key === name) return value;
  return undefined;
}

/** Follows a cell path — `name`, `0`, `size.wide` — through records and lists. A step
 * spelled with a `?` is asked for and not demanded: the path that finds nothing
 * there answers nothing instead of refusing, which is how Nushell spells an
 * optional step in `get a?` and in `$row.a?`. */
export function cellFor(value: NuValue, path: readonly string[]): NuValue {
  let current = value;
  for (const written of path) {
    const optional = written.endsWith("?");
    const step = optional ? written.slice(0, -1) : written;
    if (isRecord(current)) {
      const next = fieldOf(current, step);
      if (next === undefined) {
        if (optional) return null;
        throw new Error(`no column named ${JSON.stringify(step)}`);
      }
      current = next;
      continue;
    }
    if (isList(current)) {
      const index = Number(step);
      if (!Number.isInteger(index))
        throw new Error(`${JSON.stringify(step)} is not a row number`);
      const next = current.items.at(index);
      if (next === undefined) {
        if (optional) return null;
        throw new Error(`no row ${index}`);
      }
      current = next;
      continue;
    }
    if (optional) return null;
    throw new Error(`${typeOf(current)} has no ${JSON.stringify(step)}`);
  }
  return current;
}

/** The value as plain JSON-shaped data: what a command's answer looks like outside the engine. */
export function plainOf(value: NuValue): unknown {
  if (value === null || typeof value !== "object") return value;
  if (isList(value)) return value.items.map(plainOf);
  if (isRecord(value))
    return Object.fromEntries(
      value.entries.map(([key, item]) => [key, plainOf(item)]),
    );
  if (isCellPath(value)) return "$." + value.steps.join(".");
  return "{closure}";
}

export function typeOf(value: NuValue): string {
  if (value === null) return "nothing";
  if (typeof value === "string") return "string";
  if (typeof value === "number")
    return Number.isInteger(value) ? "int" : "float";
  if (typeof value === "boolean") return "bool";
  if (isList(value)) return "list";
  if (isRecord(value)) return "record";
  if (isCellPath(value)) return "cell path";
  return "closure";
}

/** The names a record exposes as columns, in the order it holds them. */
export function columnsOf(value: NuValue): string[] {
  if (isRecord(value)) return value.entries.map(([key]) => key);
  if (isList(value)) {
    const seen: string[] = [];
    for (const item of value.items)
      for (const key of columnsOf(item))
        if (!seen.includes(key)) seen.push(key);
    return seen;
  }
  return [];
}
