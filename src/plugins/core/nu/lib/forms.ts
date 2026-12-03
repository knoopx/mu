// The forms that stand beside a pipeline: `if`, `try`, `for`, `while`, `loop`,
// `match`, `mut`, an assignment, `not`, and the interpolated string.
//
// The grammar names every one of these already; what was missing is a meaning.
// This file gives each node one, and takes the pipeline helpers from `eval.ts`
// through a host, so a form runs the very stages a snippet writes anywhere
// else and a refusal still names the node it refused.
import { NuError } from "../commands/api";
import {
  isClosure,
  isList,
  fieldOf,
  isRecord,
  listOf,
  recordOf,
  rowsOf,
  typeOf,
  type NuValue,
} from "./values";

/** The named children of a node: what every reader here wants. */
export const named = (node: any): any[] =>
  node.children.filter((child: any) => child.isNamed);

/** A node field, under the name the grammar states it with. */
export const field = (node: any, name: string): any => {
  const found = node.childForFieldName?.(name);
  return found === null || found === undefined ? undefined : found;
};

/** A node own words. */
export const words = (node: any): string => node.text.trim();

/** The name a variable node reaches for; empty for `$in`. */
export const variableName = (node: any): string =>
  node.children
    .find(
      (child: any) => !child.type.endsWith("$") && child.type !== "cell_path",
    )
    ?.text.trim() ?? "";

/** The steps a cell path names — `name`, `0` — in the order it writes them. */
/** Three dots before the dollar: the list asks for another list own rows. */
export const spreads = (node: any): boolean =>
  node.children.some((child: any) => child.type === "...$");

export function pathOf(node: any): string[] {
  // Each step is a `path` node whose text still wears its leading dot, so the
  // dot belongs to the node and is not a separator to search for. A path spelled
  // on its own, `$.size`, opens with a `$.` token that is the spelling of the
  // path rather than a step in it, and it is left out for the same reason.
  return node.children
    .filter((child: any) => child.type === "path" || child.type === "cell_path")
    .map((child: any) => child.text.trim())
    .join("")
    .split(".")
    .filter((step: string) => step !== "");
}

/** The steps an assignment writes through, which may be none at all. */
export const cellSteps = (node: any): string[] => {
  const path = node.children.find((child: any) => child.type === "cell_path");
  return path === undefined ? [] : pathOf(path);
};

/** Two values that hold the same thing. */
export function sameValue(left: NuValue, right: NuValue): boolean {
  if (typeof left === "object" || typeof right === "object") {
    return JSON.stringify(left) === JSON.stringify(right);
  }
  return left === right;
}

/** What a condition weighs: nothing, false, zero, empty text and an empty list
 *  fall; everything else stands. */
export function truthy(value: NuValue): boolean {
  if (value === null || value === false) return false;
  if (value === true) return true;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value !== "";
  if (isList(value)) return value.items.length > 0;
  return true;
}

const ESCAPES: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  e: "\x1b",
  "0": "\0",
  "\u0022": "\u0022",
  "\x27": "\x27",
  "\\": "\\",
  "(": "(",
  ")": ")",
};

/** An escape sequence, turned into the character it means. */
export function unescapeText(text: string): string {
  const body = text.startsWith("\\") ? text.slice(1) : text;
  const unicode = /^u\{([0-9a-fA-F]+)\}$/.exec(body);
  if (unicode !== null) {
    return String.fromCodePoint(Number.parseInt(unicode[1] as string, 16));
  }
  return ESCAPES[body] ?? body;
}

/** One run of a string own words, with the escapes it holds cooked in place:
 *  the grammar hangs an escape node inside the content it belongs to, so the
 *  content text still wears the backslash it was typed with. */
export function contentText(node: any, kind: string): string {
  let out = node.text;
  for (const part of node.children.filter((child: any) => child.isNamed)) {
    if (part.type === kind) {
      out = out.replace(part.text, unescapeText(part.text));
    }
  }
  return out;
}

/** A value as the words it is printed in, which is what an interpolated string
 *  asks for: a list arrives bracketed, a record braced, nothing blank. */
export function displayValue(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (isList(value)) return `[${value.items.map(innerValue).join(", ")}]`;
  if (isRecord(value)) {
    return `{${value.entries
      .map(([key, item]) => `${key}: ${innerValue(item)}`)
      .join(", ")}}`;
  }
  return "{closure}";
}

const innerValue = (value: NuValue): string =>
  typeof value === "string" ? JSON.stringify(value) : displayValue(value);

/** `break` and `continue` are words a loop reads, not commands to look up. */
export class BreakForm extends Error {
  constructor() {
    super("break");
    this.name = "BreakForm";
  }
}

export class ContinueForm extends Error {
  constructor() {
    super("continue");
    this.name = "ContinueForm";
  }
}

/** `return` ends a definition and hands its value out. It is a control form, not
 * a command: the definition catches it, and every loop and `try` under it lets it
 * walk on out. */
export class ReturnForm extends Error {
  readonly value: NuValue;

  constructor(value: NuValue) {
    super("return");
    this.name = "ReturnForm";
    this.value = value;
  }
}

/** The pipeline helpers a form needs, and the names it binds. `eval.ts` holds
 *  all of it: a form runs the same stages a snippet writes anywhere else. */
export interface FormHost {
  of(node: any, scope: any, input: NuValue): Promise<NuValue>;
  pipeline(node: any, scope: any, input: NuValue): Promise<NuValue>;
  statement(node: any, scope: any, input: NuValue): Promise<NuValue>;
  binary(node: any, left: NuValue, right: NuValue, operator: string): NuValue;
  step(scope: any): void;
  limit(scope: any): number;
  bind(scope: any, name: string, value: NuValue): void;
  bound(scope: any, name: string): NuValue | undefined;
  unbind(scope: any, name: string): void;
}

/** A block runs the statements it holds, in order, and answers the last one.
 *  A branch written `{ … }` is a block, and the `let` and `def` a block holds
 *  bind for the block alone. */
export async function blockOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  if (node === undefined) return input;
  if (node.type !== "block") return host.pipeline(node, scope, input);
  let last: NuValue = null;
  for (const child of named(node)) {
    // A block written `{ |x| … }` carries its parameter pipes as a child: they
    // name what the block takes, they are not a statement to run.
    if (
      child.type === "comment" ||
      child.type === "val_comment" ||
      child.type === "parameter_pipes"
    )
      continue;
    last = await host.statement(child, scope, last ?? null);
  }
  return last;
}

/** `if` weighs one condition and runs the branch it picks; `else if` chains. */
export async function ifOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const condition = field(node, "condition");
  const branch = field(node, "then_branch");
  if (condition === undefined || branch === undefined) {
    throw new NuError(
      "`if` states no condition to weigh",
      "`if $x { … } else { … }`",
    );
  }
  if (truthy(await host.of(condition, scope, input))) {
    return blockOf(branch, host, scope, input);
  }
  const chained = field(node, "else_branch");
  if (chained !== undefined) return ifOf(chained, host, scope, input);
  const otherwise = field(node, "else_block");
  if (otherwise !== undefined) return blockOf(otherwise, host, scope, input);
  return null;
}

/** A failure as a value, which is what a `catch` block is handed. */
function failureOf(error: unknown): NuValue {
  const reason = error instanceof Error ? error.message : String(error);
  const hint = error instanceof NuError ? error.hint : undefined;
  return recordOf([
    ["msg", reason],
    ["type", error instanceof NuError ? "nu" : typeOf(error as NuValue)],
    ...(hint === undefined ? [] : [["hint", hint] as [string, NuValue]]),
  ]);
}

/** `try` runs a branch and, on a failure, hands it to the `catch` that follows.
 *  A `catch` written with a parameter is given the failure; `$in` carries it
 *  either way. A `break` or a `continue` is not a failure: it walks on out. */
export async function tryOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const tried = field(node, "try_branch");
  if (tried === undefined) {
    throw new NuError(
      "`try` states nothing to try",
      "`try { … } catch { |e| $e.msg }`",
    );
  }
  try {
    return await blockOf(tried, host, scope, input);
  } catch (error) {
    // A control form is not a failure: a break, a continue and a return walk on
    // out past a catch that could have taken them.
    if (
      error instanceof BreakForm ||
      error instanceof ContinueForm ||
      error instanceof ReturnForm
    )
      throw error;
    const handler = field(node, "catch_branch");
    if (handler === undefined) throw error;
    const failure = failureOf(error);
    if (handler.type === "val_closure") {
      const closure = await host.of(handler, scope, null);
      if (!isClosure(closure)) throw error;
      return await closure.call([failure]);
    }
    return blockOf(handler, host, scope, failure);
  }
}

/** `for` walks rows for what they do and answers nothing. */
export async function forOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const name = field(node, "var_name");
  const iterable = field(node, "iterable");
  const body = field(node, "body");
  if (name === undefined || iterable === undefined || body === undefined) {
    throw new NuError("`for` names no row to walk", "`for x in [1 2] { … }`");
  }
  const rows = rowsOf(await host.of(iterable, scope, input));
  return walk(words(name), rows, body, host, scope, input);
}

async function walk(
  name: string,
  rows: NuValue[],
  body: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const cap = host.limit(scope);
  const held = host.bound(scope, name) !== undefined;
  let walked = 0;
  for (const row of rows) {
    if (walked >= cap) {
      throw new NuError(
        `a loop runs past ${String(cap)} times`,
        "narrow what it walks, or take a slice first",
      );
    }
    walked += 1;
    host.step(scope);
    host.bind(scope, name, row);
    try {
      await blockOf(body, host, scope, row);
    } catch (error) {
      if (error instanceof BreakForm) break;
      if (error instanceof ContinueForm) continue;
      throw error;
    }
  }
  if (!held) host.unbind(scope, name);
  return null;
}

/** `while` weighs a condition before every turn. */
export async function whileOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const condition = field(node, "condition");
  const body = field(node, "body");
  if (condition === undefined || body === undefined) {
    throw new NuError(
      "`while` states nothing to weigh",
      "`while $x < 3 { … }`",
    );
  }
  return turning(
    () => host.of(condition, scope, input),
    body,
    host,
    scope,
    input,
  );
}

/** `loop` turns until something ends it. */
export async function loopOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const body = field(node, "body");
  if (body === undefined) throw new NuError("`loop` states no body to run");
  return turning(() => Promise.resolve(true), body, host, scope, input);
}

async function turning(
  weigh: () => Promise<NuValue>,
  body: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const cap = host.limit(scope);
  let turns = 0;
  while (truthy(await weigh())) {
    if (turns >= cap) {
      throw new NuError(
        `a loop runs past ${String(cap)} times`,
        "state a condition that ends, or break out of it",
      );
    }
    turns += 1;
    host.step(scope);
    try {
      await blockOf(body, host, scope, input);
    } catch (error) {
      if (error instanceof BreakForm) break;
      if (error instanceof ContinueForm) continue;
      throw error;
    }
  }
  return null;
}

/** `match` weighs a value against each arm in turn. An arm pattern may be a
 *  value, several values split by `|`, a name that binds the value, or `_`. */
/** `match` weighs a value against each arm in turn. A pattern may be a value,
 * several values split by `|`, a name that binds the value, `_`, a record or a
 * list holding the same shape, and a guard written after it that has to hold. */
export async function matchOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const scrutinee = field(node, "scrutinee");
  if (scrutinee === undefined) {
    throw new NuError(
      "`match` weighs nothing",
      "`match $x { 1 => \"one\", _ => \"other\" }`",
    );
  }
  const value = await host.of(scrutinee, scope, input);
  for (const arm of node.children.filter((child: any) => child.isNamed)) {
    const written = field(arm, "expression");
    if (arm.type === "default_arm")
      return written === undefined ? null : host.of(written, scope, value);
    const pattern = field(arm, "pattern");
    if (pattern === undefined) continue;
    const guard = named(pattern).find((p: any) => p.type === "match_guard");
    const caught: [string, NuValue][] = [];
    let held;
    for (const part of named(pattern)) {
      if (await patternHolds(part, value, host, scope, caught)) {
        held = part;
        break;
      }
    }
    if (held === undefined) continue;
    // What a pattern named is bound for the arm, and for the guard standing
    // after it; a guard that fails takes those names back again.
    const before: [string, NuValue | undefined][] = caught.map(([name]) => [
        name,
        host.bound(scope, name),
      ]);
    for (const [name, item] of caught) host.bind(scope, name, item);
    const weighed = guard === undefined ? undefined : named(guard)[0];
    if (weighed !== undefined && !truthy(await host.of(weighed, scope, value))) {
      for (const [name, previous] of before) {
        if (previous === undefined) host.unbind(scope, name);
        else host.bind(scope, name, previous);
      }
      continue;
    }
    return written === undefined ? null : host.of(written, scope, value);
  }
  return null;
}

/** `mut` binds a name the snippet can write to again. */
export async function mutOf(
  node: any,
  host: FormHost,
  scope: any,
): Promise<NuValue> {
  const name = field(node, "var_name");
  const value = field(node, "value");
  if (name === undefined)
    throw new NuError("`mut` names nothing", "`mut total = 0`");
  host.bind(
    scope,
    words(name),
    value === undefined ? null : await host.pipeline(value, scope, null),
  );
  return null;
}

const ASSIGN_OPS = new Set(["=", "+=", "-=", "*=", "/=", "%=", "++="]);

/** The write an assignment spells: `=`, or `+=` and its kin. */
const assignOperator = (node: any): string => {
  const token = node.children.find(
    (child: any) => !child.isNamed && ASSIGN_OPS.has(child.text.trim()),
  );
  return token === undefined ? "=" : token.text.trim();
};

/** `$a = 2`, `$a += 2`, and `$a.0 = 9` after a `mut` bound the name. A record
 *  or list is copied along the path rather than written through in place. */
export async function assignmentOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const target = field(node, "lhs");
  const source = field(node, "rhs");
  if (target === undefined || source === undefined) {
    throw new NuError("an assignment is missing a side", "`$a = 2`");
  }
  if (target.type !== "val_variable") {
    throw new NuError(
      "an assignment writes a variable",
      "`mut a = 1` binds one, then `$a = 2` writes it",
    );
  }
  const name = variableName(target);
  if (name === "") throw new NuError("an assignment names nothing", "`$a = 2`");
  const held = host.bound(scope, name);
  if (held === undefined) {
    throw new NuError(
      `there is no name $${name} in this environment`,
      `mut ${name} = … binds one a snippet can write to`,
    );
  }
  const written = await host.pipeline(source, scope, input);
  const operator = assignOperator(node);
  const value =
    operator === "="
      ? written
      : host.binary(node, held, written, operator.slice(0, -1));
  const steps = cellSteps(target);
  host.bind(
    scope,
    name,
    steps.length === 0 ? value : withPath(held, steps, value),
  );
  return null;
}

/** A value with one step of its path replaced, the copies made along the way. */
function withPath(
  value: NuValue,
  steps: readonly string[],
  written: NuValue,
): NuValue {
  const [step, ...rest] = steps;
  if (isRecord(value)) {
    return recordOf(
      value.entries.map(([key, item]) => [
        key,
        key === step
          ? rest.length === 0
            ? written
            : withPath(item, rest, written)
          : item,
      ]),
    );
  }
  if (isList(value)) {
    const index = Number(step);
    if (!Number.isInteger(index)) {
      throw new NuError(`${JSON.stringify(step)} is not a row number`);
    }
    return listOf(
      value.items.map((item, at) =>
        at === index
          ? rest.length === 0
            ? written
            : withPath(item, rest, written)
          : item,
      ),
    );
  }
  throw new NuError(`${typeOf(value)} has no ${JSON.stringify(step)}`);
}

/** `not $x` and `-3`: one word, one value. */
export async function unaryOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<NuValue> {
  const operator =
    node.children.find((child: any) => !child.isNamed)?.text.trim() ?? "";
  const target = named(node)[0];
  if (target === undefined)
    throw new NuError("an expression is missing its side");
  const value = await host.of(target, scope, input);
  if (operator === "not" || operator === "!") return !truthy(value);
  if (operator === "-") {
    if (typeof value !== "number") {
      throw new NuError(`- needs a number, got ${typeOf(value)}`);
    }
    return -value;
  }
  if (operator === "+") return value;
  throw new NuError(`${operator} is not an operator this environment runs`);
}

/** The interpolated string: `$"($name) holds ($count) rows"`. Text between the
 *  brackets is taken as written, a bracket runs a pipeline, and `$in` inside
 *  one is the input the string stands in. A `$` escape gives back the bracket
 *  or the dollar it wears. */
export async function interpolatedOf(
  node: any,
  host: FormHost,
  scope: any,
  input: NuValue,
): Promise<string> {
  let out = "";
  for (const child of node.children) {
    if (child.type === "escaped_interpolated_content") {
      out += contentText(child, "inter_escape_sequence");
    } else if (child.type === "unescaped_interpolated_content") {
      out += child.text;
    } else if (child.type === "inter_escape_sequence") {
      out += unescapeText(child.text);
    } else if (child.type === "expr_interpolated") {
      const inner =
        child.children.find((step: any) => step.type === "pipeline") ?? child;
      out += displayValue(await host.pipeline(inner, scope, input));
    }
  }
  return out;
}


/** Does this pattern hold for the value? A name catches it, a record or a list
 * pattern holds when the value wears the same shape, and anything else is a value
 * weighed against it. Names a pattern catches are collected for the caller to
 * bind once the arm is taken. */
async function patternHolds(
  part: any,
  value: NuValue,
  host: FormHost,
  scope: any,
  caught: [string, NuValue][],
): Promise<boolean> {
  if (part.type === "match_guard") return false;
  if (words(part) === "_") return true;
  if (part.type === "val_variable") {
    const name = variableName(part);
    if (name !== "") caught.push([name, value]);
    return true;
  }
  if (part.type === "val_record")
    return recordPatternHolds(part, value, host, scope, caught);
  if (part.type === "val_list") return listPatternHolds(part, value, host, scope, caught);
  return sameValue(await host.of(part, scope, value), value);
}

/** `{name}` catches a column by name, `{a: $x}` catches it under another name, and
 * a value written beside the key is weighed against the column. */
async function recordPatternHolds(
  part: any,
  value: NuValue,
  host: FormHost,
  scope: any,
  caught: [string, NuValue][],
): Promise<boolean> {
  if (!isRecord(value)) return false;
  const body = field(part, "record_body") ?? part;
  for (const entry of named(body)) {
    if (entry.type !== "record_entry") continue;
    const steps = named(entry);
    const item = fieldOf(value, words(steps[0]));
    const written = steps[1];
    if (written === undefined) {
      if (item === undefined) return false;
      caught.push([words(steps[0]), item]);
      continue;
    }
    if (item === undefined) return false;
    if (written.type === "val_variable") {
      const name = variableName(written);
      if (name !== "") caught.push([name, item]);
      continue;
    }
    if (!sameValue(item, await host.of(written, scope, value))) return false;
  }
  return true;
}


/** `[$a, $b]` holds a list of the same length; `[$first, ...$rest]` gathers what
 * the named ones let go. */
async function listPatternHolds(
  part: any,
  value: NuValue,
  host: FormHost,
  scope: any,
  caught: [string, NuValue][],
): Promise<boolean> {
  if (!isList(value)) return false;
  const body = field(part, "list_body") ?? part;
  const entries = named(body)
    .filter((child: any) => child.type !== "...")
    .map((child: any) => (child.type === "val_entry" ? named(child)[0] : child))
    .filter((child: any) => child !== undefined);
  const gathered = field(body, "rest");
  if (gathered === undefined && value.items.length !== entries.length) return false;
  if (gathered !== undefined && value.items.length < entries.length) return false;
  for (const [index, entry] of entries.entries()) {
    const item = value.items[index];
    if (item === undefined) return false;
    if (!(await patternHolds(entry, item, host, scope, caught))) return false;
  }
  if (gathered !== undefined) {
    const name = words(gathered).replace(/^\.+\$?/, "");
    if (name !== "")
      caught.push([name, listOf(value.items.slice(entries.length))]);
  }
  return true;
}
