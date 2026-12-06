// Turns a parsed tree into values.
//
// Every node type is named here. Anything not named is refused with the node's
// own name, which is what keeps a blank environment blank: an unsupported form
// never falls through to something plausible, and the message names what the
// snippet tried to do.
import { NuError, type CommandSet, type NuCommand } from "../commands/api";
import { callOf, longestName } from "../commands/set";
import {
  cellFor,
  cellPathOf,
  isList,
  isRecord,
  listOf,
  recordOf,
  rowsOf,
  typeOf,
  type NuValue,
} from "./values";
import { startExternal, type ProgramStarter } from "./program";
import { parseNu } from "./grammar";
import { MAX_PROGRAM_ARGS, OUT_CONVERSION_NAMES } from "../constants";
import {
  BreakForm,
  ContinueForm,
  ReturnForm,
  assignmentOf,
  blockOf,
  contentText,
  field,
  forOf,
  ifOf,
  interpolatedOf,
  loopOf,
  matchOf,
  mutOf,
  named,
  pathOf,
  sameValue,
  spreads,
  tryOf,
  unescapeText,
  unaryOf,
  variableName,
  whileOf,
  type FormHost,
} from "./forms";

export interface RunOptions {
  commands: CommandSet;
  maxSteps: number;
  maxItems: number;

  /**
   * Called by a command that read a file, with the path it read it at. A tool
   * uses it to name the language a page of answer words is written in. It is
   * not counted as a step.
   */
  onRead?: (path: string) => void;

  /** A signal that stops a program this snippet started, the same way it stops
   * the snippet itself. */
  signal?: AbortSignal;

  /** How a caret call starts its program. The app runner answers this by
   * default, and a test stands in one of its own. */
  startProgram?: ProgramStarter;
}

interface Scope {
  locals: Map<string, NuValue>;
  steps: number;
  options: RunOptions;
  defined: CommandSet;
}

const UNITS: Record<string, number> = {
  b: 1,
  kb: 1000,
  mb: 1000 ** 2,
  gb: 1000 ** 3,
  tb: 1000 ** 4,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  ns: 1,
  us: 1000,
  ms: 1000 ** 2,
  sec: 1000 ** 3,
  min: 60 * 1000 ** 2,
  hr: 3600 * 1000 ** 2,
  day: 86400 * 1000 ** 2,
  wk: 604800 * 1000 ** 2,
};

const OPERATORS = new Set([
  "+",
  "-",
  "*",
  "/",
  "//",
  "%",
  "**",
  "==",
  "!=",
  "<",
  ">",
  "<=",
  ">=",
  "=~",
  "!~",
  "and",
  "or",
  "++",
  "like",
  "not-like",
  "mod",
  "in",
  "not-in",
  "has",
  "not-has",
  "starts-with",
  "not-starts-with",
  "ends-with",
  "not-ends-with",
  "xor",
  "bit-or",
  "bit-xor",
  "bit-and",
  "bit-shl",
  "bit-shr",
]);

// A flag node spells itself out: its dashes, its name, and — when the snippet
// wrote `--name=value` — an `=` and the value. The name is the identifier child,
// never the last child: the last one is the value, and taking it for the flag
// hands the command a switch named after what it should have been given.
const flagNameOf = (node: any): string => {
  const marker = node.children.find(
    (child: any) =>
      child.type === "long_flag_identifier" ||
      child.type === "short_flag_identifier",
  );
  return marker === undefined ? "" : marker.text.trim();
};

// The value written after `=` inside a flag; null when the flag stands alone.
const flagValueOf = (node: any): any | null => {
  const at = node.children.findIndex((child: any) => child.type === "=");
  if (at < 0) return null;
  const value = node.children.slice(at + 1).find((child: any) => child.isNamed);
  return value === undefined ? null : value;
};

// The parameter types that mean a switch: a flag that stands on its own.
const SWITCH_TYPES = new Set(["bool", "boolean", "switch"]);

const words = (node: any): string => node.text.trim();

/** What a form from forms.ts asks the interpreter for: the same pipeline walk, the
 *  same step count, and the names the snippet holds. */
const host: FormHost = {
  of: (node, scope, input) => expressionOf(node, scope as Scope, input),
  pipeline: (node, scope, input) => bodyOf(node, scope as Scope, input),
  statement: (node, scope, input) => statementOf(node, scope as Scope, input),
  binary: (node, left, right, operator) => binary(node, left, right, operator),
  step: (scope) => step(scope as Scope),
  limit: (scope) => (scope as Scope).options.maxItems,
  bind: (scope, name, value) => (scope as Scope).locals.set(name, value),
  bound: (scope, name) => (scope as Scope).locals.get(name),
  unbind: (scope, name) => (scope as Scope).locals.delete(name),
};

export async function runScript(
  tree: any,
  options: RunOptions,
): Promise<{ value: NuValue; steps: number }> {
  const scope: Scope = {
    locals: new Map<string, NuValue>([
      ["true", true],
      ["false", false],
      ["null", null],
    ]),
    steps: 0,
    options,
    defined: options.commands,
  };

  let last: NuValue = null;
  for (const statement of named(tree.rootNode)) {
    if (statement.type === "comment") continue;
    last = await statementOf(statement, scope, null);
  }
  return { value: last, steps: scope.steps };
}

function step(scope: Scope): void {
  scope.steps += 1;
  if (scope.steps > scope.options.maxSteps)
    throw new NuError(
      `the snippet ran past ${scope.options.maxSteps} steps`,
      "narrow the pipeline: fewer rows, fewer calls",
    );
}

async function statementOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  step(scope);
  switch (node.type) {
    case "pipeline":
      return pipelineOf(node, scope, input);
    case "stmt_let": {
      const name = named(node).find((child) => child.type === "identifier");
      const body = named(node).find((child) => child.type === "pipeline");
      if (name === undefined) throw new NuError("`let` names nothing");
      scope.locals.set(words(name), await bodyOf(body, scope, null));
      return null;
    }
    case "stmt_mut":
      return mutOf(node, host, scope);
    case "ctrl_for":
      return forOf(node, host, scope, input);
    case "ctrl_while":
      return whileOf(node, host, scope, input);
    case "ctrl_loop":
      return loopOf(node, host, scope, input);
    case "decl_def":
      return defineOf(node, scope);
    case "ERROR":
    case "MISSING":
      // The grammar gave up inside the snippet. The tool checks `hasError` first,
      // so this path is for a caller that did not: name the words the parser
      // choked on rather than the node type it produced.
      throw new NuError(
        `the snippet does not parse as Nushell near ${JSON.stringify(node.text.trim().slice(0, 40))}`,
        `line ${node.startPosition.row + 1}, column ${node.startPosition.column + 1}`,
      );
    default:
      throw new NuError(
        `${JSON.stringify(node.type)} is not a form this environment runs`,
        "let, mut, def, if, try, for, while, loop, and match",
      );
  }
}

/** The two keywords Nushell's `parse_pipeline` names as unwelcome in a pipeline
 *  (crates/nu-parser/src/parse_pipelines.rs, `b"while" | b"loop"`). */
const LOOP_KEYWORDS = new Set(["while", "loop"]);

/** Whether the `ERROR` just after this node holds a `|` — the grammar's mark that
 *  a pipe followed something it could not read as an element. */
function pipeFollows(node: any): boolean {
  const siblings: any[] = node.parent?.children ?? [];
  // Tree-sitter hands out a fresh wrapper on every access, so two reads of the
  // same node are never the same object. Its id is.
  const at = siblings.findIndex((child: any) => child.id === node.id);
  const next = siblings[at + 1];
  return (
    next !== undefined &&
    next.type === "ERROR" &&
    next.children.some((child: any) => child.type === "|")
  );
}

/**
 * The words Nushell refuses a loop standing in a pipeline with, or null when the
 * snippet holds no such loop.
 *
 * Nushell's `parse_pipeline` reads the head of every command in a multi-element
 * pipeline — the first part past any `NAME=value` environment shorthand — and a
 * head of `while` or `loop` is a `ParseError::BuiltinCommandInPipeline`: a loop
 * is a statement without output, so it has nothing to hand the element after it
 * (crates/nu-parser/src/parse_pipelines.rs). Measured against nushell 0.117.0:
 *
 *   $ nu -c "[1 2] | while true { break }"
 *   x Statement used in pipeline.
 *   help: 'while' keyword is not allowed in pipeline. Use 'while' by itself,
 *         outside of a pipeline.
 *
 * tree-sitter-nu does not model a pipeline element, so it recovers these as an
 * `ERROR` node beside the keyword instead of a head to read. Both shapes it
 * produces are read here: the keyword inside an `ERROR` whose parent is a
 * `pipeline`, and a `ctrl_while`/`ctrl_loop` with the `ERROR` holding the `|` that
 * followed it standing just beside it. What the grammar reads as a statement of
 * its own is not among them — `let x = while true { break }` runs in the real
 * shell, and so does `while true { break }` standing alone.
 */
export function loopInPipelineOf(tree: any): string | null {
  const held: string[] = [];
  const visit = (node: any): void => {
    const type = String(node.type ?? "");
    if (LOOP_KEYWORDS.has(type)) {
      const parent = node.parent;
      // A keyword the grammar could not read as an element of the pipeline it
      // stands in, or one the grammar read as a statement and then found a pipe
      // trailing it.
      const inPipeline = parent?.type === "ERROR" && parent.parent?.type === "pipeline";
      const trailed =
        parent !== undefined &&
        (parent.type === "ctrl_while" || parent.type === "ctrl_loop") &&
        pipeFollows(parent);
      if (inPipeline || trailed) held.push(type);
    }
    for (const child of node.children) visit(child);
  };
  visit(tree.rootNode);
  const keyword = held[0];
  if (keyword === undefined) return null;
  return `'${keyword}' keyword is not allowed in pipeline. Use '${keyword}' by itself, outside of a pipeline.`;
}

/**
 * A pipeline run. Nushell's `Pipeline` holds `elements: Vec<PipelineElement>`
 * (crates/nu-protocol/src/ast/pipeline.rs), and `parse_pipeline` walks them in
 * order under the comment "the output becomes the input for the next pipeline
 * element" (crates/nu-parser/src/parse_pipelines.rs). That is all this does:
 * each element answers, and its answer is the next element's input.
 *
 * Nushell's evaluator has no hook that hands an element back to its caller —
 * `eval_ir_block` and `eval_ir_call` in crates/nu-engine/src/eval_ir.rs take an
 * input and answer a value, and that is the whole of it. A ledger of the
 * elements a snippet reached was this project's own, drawn by a band. It does
 * not belong in the interpreter, and it is not here.
 */
async function pipelineOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  let current = input;
  for (const element of named(node)) {
    if (element.type !== "pipe_element")
      throw new NuError(
        `a pipeline holds ${element.type}, not a pipeline element`,
      );
    current = await bodyOf(element, scope, current ?? null);
  }
  return current ?? null;
}

async function bodyOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  if (node === undefined) return input;
  const parts = named(node);
  // A value can wear a cell path after it — `[5 6].1`, `{a: {b: 1}}.a.b` — and the
  // grammar hangs that path beside the value rather than inside it, so the walk
  // is taken off the element and put onto the value the element left behind.
  const paths = parts.filter((part: any) => part.type === "cell_path");
  const held = parts.filter((part: any) => part.type !== "cell_path");
  if (node.type === "pipe_element") {
    if (held.length !== 1)
      throw new NuError(
        `a pipeline element holds ${parts.length} expressions`,
      );
    return walked(await expressionOf(held[0], scope, input), paths);
  }
  if (node.type === "pipeline") return pipelineOf(node, scope, input);
  // A block holds what a script holds: a binding, a loop, a branch. Those are
  // statements and not values, so they run the way the script body runs them — a
  // `let` written inside a closure is the same words as one at the top of the
  // snippet, and reading it as a value names nothing the environment runs.
  if (/^(stmt|ctrl)_/.test(String(node.type ?? "")))
    return statementOf(node, scope, input);
  return expressionOf(node, scope, input);
}

/** A value with the cell paths written after it, walked through one after the
 * other. An optional step — `($row).a?` — gives nothing rather than a refusal. */
function walked(value: NuValue, paths: readonly any[]): NuValue {
  return paths.reduce((current, path) => cellFor(current, pathOf(path)), value);
}

/** The node types that read a cell path out of their own children: a variable
 * reaches for a name and then walks, and `$.name` is the walk itself stated. */
const WEARS_PATH_INSIDE = new Set(["val_variable", "val_cellpath"]);

/** The column a bare word names: one `path` node, or the several the grammar
 * splits a dotted word into — `size`, `size.wide`. */
function columnSteps(node: any): string[] {
  const written = node.children
    .filter((child: any) => child.type === "path")
    .map((child: any) => child.text)
    .join("");
  return (written === "" ? node.text : written)
    .split(".")
    .filter((step: string) => step !== "");
}

async function expressionOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  step(scope);
  // A value can wear a cell path after it — `[5 6].1`, `{a: {b: 1}}.a.b` — and the
  // grammar hangs that path beside the value rather than inside it. The value is
  // read on its own first, then the path is walked through it. A variable, and a
  // path spelled on its own, carry theirs inside, where their own reader reaches
  // for it.
  const worn = node.children.filter((child: any) => child.type === "cell_path");
  if (worn.length > 0 && !WEARS_PATH_INSIDE.has(node.type))
    return walked(
      await expressionOf(
        {
          type: node.type,
          text: node.text,
          isNamed: true,
          children: node.children.filter(
            (child: any) => child.type !== "cell_path",
          ),
        },
        scope,
        input,
      ),
      worn,
    );
  switch (node.type) {
    case "command":
    case "where_command":
      return await commandOf(node, scope, input);
    case "pipeline":
      return await pipelineOf(node, scope, input);
    case "block":
      return await closureOf(node, [], scope);
    case "val_closure":
      return await closureOf(node, paramsOf(node), scope);
    case "expr_binary":
      return await binaryOf(node, scope, input);
    case "expr_parentheses":
      return bodyOf(named(node)[0], scope, input);
    case "path":
      // A column word standing inside a row condition reads that column of the
      // row the condition stands on — `where size > 1mb`.
      if (input === null || input === undefined)
        throw new NuError(
          "a column word stands outside a row",
          "where { |row| $row.name }",
        );
      return cellFor(input, columnSteps(node));
    case "where_predicate":
      return await predicateValue(node, scope, input);
    case "val_number":
      // An underscore between digits is a separator Nushell allows, not part of
      // the number the snippet means.
      return Number(node.text.replace(/_/g, ""));
    case "val_filesize":
    case "val_duration":
      return unitOf(node);
    case "val_bool":
      return node.text === "true";
    case "val_nothing":
    case "val_null":
      return null;
    case "val_string":
      return await stringOf(node, scope);
    case "val_variable":
      return await variableOf(node, scope, input);
    case "val_cellpath":
      // `$.name` on its own is a path stated as a value — what `get`, `select` and
      // `has` are handed, and what `has` weighs a row against. It walks nothing
      // until a command or an operator walks it.
      return cellPathOf(pathOf(node));
    case "val_list": {
      const items: NuValue[] = [];
      for (const child of named(node)
        .flatMap((child) =>
          child.type === "list_body" ? named(child) : [child],
        )
        .filter((child) => child.type !== "val_comment")) {
        // A spread empties a list into the one being written: `[...$rows 3]`.
        // The grammar wears it as a variable whose dollar carries three dots.
        const poured = named(child).find(
          (inner: any) => inner.type === "val_variable" && spreads(inner),
        );
        if (poured !== undefined) {
          items.push(...rowsOf(await valueOf(poured, scope, null)));
          continue;
        }
        items.push(await valueOf(child, scope, null));
      }
      return listOf(items);
    }
    case "val_table": {
      // `[[n, v]; [a, 1] [b, 2]]` is a list of records: the first row names the
      // columns, the rest fill them. A short row gets `null`, not a guess.
      const sides = named(node).filter((child) => child.type === "val_list");
      if (sides.length === 0)
        throw new NuError("a table names its columns", "[[a, b]; [1, 2]]");
      const columns = named(sides[0])
        .flatMap((entry) =>
          entry.type === "list_body" ? named(entry) : [entry],
        )
        .map((entry) => (entry.type === "val_entry" ? entry.text.trim() : ""))
        .map((word) => word.replace(/^"|"$/g, ""));
      const rows: NuValue[] = [];
      for (const row of sides.slice(1)) {
        const cells = named(row)
          .flatMap((entry) =>
            entry.type === "list_body" ? named(entry) : [entry],
          )
          .map((entry) =>
            entry.type === "val_entry" ? (entry.children[0] ?? entry) : entry,
          );
        const filled: [string, NuValue][] = [];
        for (const [index, column] of columns.entries())
          filled.push([
            column,
            cells[index] === undefined
              ? null
              : await valueOf(cells[index], scope, null),
          ]);
        rows.push(recordOf(filled));
      }
      return listOf(rows);
    }
    case "val_record":
      return recordOf(await recordEntries(node, scope));
    case "val_range":
      return rangeOf(node, scope);
    case "val_interpolated":
      return interpolatedOf(node, host, scope, input);
    case "expr_parenthesized":
      return walked(
        await bodyOf(named(node)[0], scope, input),
        node.children.filter((child: any) => child.type === "cell_path"),
      );
    case "ctrl_if":
      return ifOf(node, host, scope, input);
    case "ctrl_try":
      return tryOf(node, host, scope, input);
    case "ctrl_match":
      return matchOf(node, host, scope, input);
    case "expr_unary":
      return unaryOf(node, host, scope, input);
    case "assignment":
      return assignmentOf(node, host, scope, input);
    case "val_entry":
    case "record_entry":
      return valueOf(named(node).at(-1), scope, input);
    default:
      throw new NuError(
        `${JSON.stringify(node.type)} is not a value this environment runs`,
        "numbers, strings, bools, nothing, lists, records, ranges, closures, if, try, match",
      );
  }
}

async function valueOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  return node.type === "val_entry" || node.type === "record_entry"
    ? valueOf(named(node).at(-1), scope, input)
    : expressionOf(node, scope, input);
}

async function recordEntries(
  node: any,
  scope: Scope,
): Promise<[string, NuValue][]> {
  const entries: [string, NuValue][] = [];
  for (const child of named(node)) {
    if (child.type !== "record_body") continue;
    for (const entry of named(child)) {
      const parts = named(entry);
      const key = parts[0]?.text.trim().replace(/^"|"$/g, "") ?? "";
      const value = parts.at(-1);
      if (key === "") throw new NuError("a record entry names nothing");
      entries.push([key, await valueOf(value, scope, null)]);
    }
  }
  return entries;
}

function unitOf(node: any): number {
  const unit = named(node).find(
    (child) => child.type === "filesize_unit" || child.type === "duration_unit",
  );
  const amount = Number(named(node)[0]?.text ?? node.text);
  const scale = UNITS[(unit?.text ?? "").toLowerCase()];
  if (!Number.isFinite(amount) || scale === undefined)
    throw new NuError(
      `${JSON.stringify(node.text)} has no unit this environment knows`,
    );
  return amount * scale;
}

async function rangeOf(node: any, scope: Scope): Promise<NuValue> {
  const sides = named(node);
  // A range of two sides counts by one; a middle number is the step.
  if (sides.length !== 2 && sides.length !== 3) {
    throw new NuError("a range has a start and an end", "`1..4`, or `1..2..9`");
  }
  const first = Number(await expressionOf(sides[0], scope, null));
  const step =
    sides.length === 3 ? Number(await expressionOf(sides[1], scope, null)) : 1;
  const last = Number(await expressionOf(sides.at(-1), scope, null));
  if (!Number.isFinite(first) || !Number.isFinite(last))
    throw new NuError(
      "a range counts between two numbers",
      `it asked for ${JSON.stringify(node.text.trim())}`,
    );
  // `1..4` holds four rows and `1..<4` holds three — the bare `..` is inclusive,
  // which is the opposite of the range operator most readers expect.
  const exclusive = node.children.some((child: any) => child.text === "..<");
  const down = last < first;
  const stride = step === 0 ? 1 : Math.abs(step);
  const items: NuValue[] = [];
  for (
    let value = first;
    down ? value >= last : value <= last;
    value += down ? -stride : stride
  ) {
    if (!Number.isFinite(value))
      throw new NuError("a range has to count in whole steps");
    if (items.length >= scope.options.maxItems)
      throw new NuError(
        `a range of ${first}..${last} is past the ${scope.options.maxItems}-row cap`,
        "take a slice of it",
      );
    items.push(value);
  }
  if (exclusive && items.length > 0) items.pop();
  return listOf(items);
}

function paramsOf(node: any): string[] {
  const pipes = node.children.find(
    (child: any) => child.type === "parameter_pipes",
  );
  if (pipes === undefined) return [];
  // `{ |x| … }` carries each parameter as an unnamed node holding the name, and
  // the pipes are siblings of it, so the pipes themselves have to be skipped.
  return pipes.children
    .filter((child: any) => child.type === "parameter")
    .map((child: any) =>
      (
        child.children.find((inner: any) => inner.type === "identifier")
          ?.text ?? child.text
      )
        .trim()
        .replace(/[?\[\]]/g, ""),
    )
    .filter((name: string) => name !== "");
}

async function closureOf(
  node: any,
  params: string[],
  scope: Scope,
): Promise<NuValue> {
  // The body is every statement the block holds: they run in the order written,
  // and the last one answers. A block that holds a `let` and a pipeline is not
  // just the pipeline it ends with.
  const body = statementsOf(node);
  const written = scope.locals;
  return {
    kind: "closure",
    params,
    call: (args: NuValue[]) => {
      // The block runs in a frame opened over the names held where it was
      // written: its parameters and the names its `let` binds belong to this
      // call alone and go when it answers.
      const frame = new Map(written);
      params.forEach((name, index) => frame.set(name, args[index] ?? null));
      // The row a block was handed is also its input, which is what an
      // unwritten parameter reaches for.
      return runBody(body, { ...scope, locals: frame }, args[0] ?? null);
    },
  };
}

/**
 * The statements a block carries, in the order written. The pipes naming the
 * parameters belong to the call that runs the block and are never run, and a
 * block wrapped inside the closure node is opened to what it holds: run as a
 * statement of its own, that node answers a closure instead of the rows.
 */
function statementsOf(node: any): any[] {
  const held = named(node).filter((child: any) => child !== undefined);
  const wrapped = held.find(
    (child: any) => child.type === "block" || child.type === "val_closure",
  );
  if (wrapped !== undefined) return statementsOf(wrapped);
  return held.filter((child: any) => child.type !== "parameter_pipes");
}

/** One block's statements, run in order in one frame; the last answers. */
async function runBody(
  statements: readonly any[],
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  let last: NuValue = input;
  for (const statement of statements)
    last = await bodyOf(statement, scope, last);
  return last;
}

/**
 * A default read from the words the signature wrote for it: the words are parsed
 * and run as the value they spell, the same reading a snippet of its own gets.
 */
async function readDefault(
  text: string,
  scope: Scope,
  frame: Map<string, NuValue>,
): Promise<NuValue> {
  const { tree } = await parseNu(text);
  const first = named(tree?.rootNode)[0] ?? tree?.rootNode;
  return statementOf(first, { ...scope, locals: frame }, null);
}

async function defineOf(node: any, scope: Scope): Promise<NuValue> {
  const head = named(node).find((child) => child.type === "cmd_identifier");
  const declared = named(node)
    .filter((child) => child.type === "parameter_bracks")
    .flatMap((bracks) => named(bracks))
    .filter((child) => child.type === "parameter");
  // A parameter names itself, carries a default, or gathers what is left over:
  // `def f [a, b = 2, ...rest] { … }`. A type the snippet states is read and
  // let through: this environment types nothing it runs.
  // A parameter names itself, unless it gathers what is left over — the rest
  // word belongs to `restName`, and binding it twice would hand it rows twice.
  const paramName = (parameter: any): string => {
    if (field(parameter, "param_rest") !== undefined) return "";
    const stated = field(parameter, "param_name");
    if (stated !== undefined) return words(stated);
    const held = named(parameter).find(
      (child: any) => child?.type === "identifier",
    );
    return held === undefined ? "" : words(held);
  };
  const restName = (parameter: any): string => {
    const gathered = field(parameter, "param_rest");
    if (gathered === undefined) return "";
    const gatheredName =
      field(gathered, "name") ??
      gathered.children.find((inner: any) => inner.type === "identifier") ??
      gathered;
    return words(gatheredName).replace(/^\.\.\./, "");
  };
  const rest = declared.map(restName).find((name: string) => name !== "");
  // Each parameter's default is read where the parameter stands, because the
  // grammar may hang the value beside the name instead of inside it: `[a, b = 2]`
  // is three words in the brackets and one node of its own in the name.
  // A default is read where the `=` of it stands. The grammar may hold `b = 2`
  // inside the parameter or spread it across the brackets beside it, so every
  // node of the signature is looked through: what stands before the `=` is the
  // name, what stands after it is the value.
  const defaults = new Map<string, any>();
  const readEquals = (holder: any): void => {
    const held = (holder.children ?? []).filter(
      (child: any) => String(child.text ?? "").trim() !== "",
    );
    for (let index = 1; index < held.length - 1; index += 1) {
      if (String(held[index].text ?? "").trim() !== "=") continue;
      const name = words(held[index - 1]).replace(/^\.\.\./, "");
      if (name !== "") defaults.set(name, held[index + 1]);
    }
    for (const child of named(holder)) readEquals(child);
  };
  for (const bracks of named(node).filter(
    (child) => child.type === "parameter_bracks",
  ))
    readEquals(bracks);
  const params = declared.map(paramName).filter((name) => name !== "");
  // A name the brackets state with a default on it can be a node of its own, and
  // a call still has to fill it.
  for (const name of defaults.keys())
    if (!params.includes(name)) params.push(name);
  // Failing every node reading of it, the signature's own words are read: the
  // brackets are cut where the snippet wrote commas and an `=`, and what stands
  // after the `=` is the default. A default holding a comma of its own — a list,
  // a record — is past this reading and stays a parameter the call must fill.
  const writtenDefaults = new Map<string, string>();
  for (const bracks of named(node).filter(
    (child) => child.type === "parameter_bracks",
  )) {
    const stated = String(bracks.text ?? "")
      .replace(/^\s*\[/, "")
      .replace(/\]\s*$/, "");
    for (const part of stated.split(",")) {
      const at = part.indexOf("=");
      if (at < 0) continue;
      const name = part
        .slice(0, at)
        .trim()
        .replace(/^\.\.\./, "");
      const value = part.slice(at + 1).trim();
      if (name !== "" && value !== "" && !defaults.has(name))
        writtenDefaults.set(name, value);
    }
  }
  // A `def` body is a block: every statement it holds runs, in order, and the
  // last one answers. What the body binds belongs to the call, so a definition
  // leaves no name behind in the snippet that wrote it.
  const block = named(node).find((child) => child.type === "block");
  if (block === undefined)
    throw new NuError("a definition holds no block of its own");
  if (head === undefined) throw new NuError("a definition names nothing");
  const name = words(head);
  if (scope.options.commands.find(name) !== undefined)
    throw new NuError(
      `${name} is already a command here`,
      "a definition cannot take a built-in command's name",
    );
  scope.defined = childSet(scope.defined, {
    name,
    summary: "defined by the snippet",
    run: async (call) => {
      const frame = new Map(scope.locals);
      for (const [index, parameter] of params.entries()) {
        const taken = call.positional[index];
        const written =
          defaults.get(parameter) ?? writtenDefaults.get(parameter);
        if (taken !== undefined) frame.set(parameter, taken);
        else if (written !== undefined)
          // A default is read where the call stands, so it can name a
          // parameter written before it: `def f [a, b = ($a + 1)] { … }`.
          frame.set(
            parameter,
            typeof written === "string"
              ? await readDefault(written, scope, frame)
              : await expressionOf(written, { ...scope, locals: frame }, null),
          );
        // A parameter left unfilled stands for the input the call was handed.
        else frame.set(parameter, call.input);
      }
      // A rest parameter gathers what the named ones let go.
      if (rest !== undefined && rest !== "")
        frame.set(rest, listOf(call.positional.slice(params.length)));
      try {
        return await blockOf(
          block,
          host,
          { ...scope, locals: frame },
          call.input,
        );
      } catch (cause) {
        // `return` ends a definition and hands its value out: the definition
        // is the one that catches it.
        if (cause instanceof ReturnForm) return cause.value;
        throw cause;
      }
    },
  });
  return null;
}

async function commandOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  // `where` is its own node in the grammar and carries no `cmd_identifier`, so
  // it is answered before the search for a name — otherwise the row-condition
  // form, whose keyword is an unnamed token, reads as a nameless command.
  if (node.type === "where_command") return whereOf(node, scope, input);

  const kids = named(node);
  const head = kids.find((child) => child.type === "cmd_identifier");
  if (head === undefined) throw new NuError("a command has no name here");

  // A caret asks for a program instead of a command, and it is spelled the way
  // Nushell spells it: the word under the caret names the program, and every word
  // after it is an argument of that program rather than a name looked up here.
  // Permission stands outside the interpreter: the guardrails engine reads this
  // same tree, and its rule on a caret call refuses the snippet until the person
  // at the window stands that rule down for one call.
  if (node.children.some((child: any) => child.text === "^"))
    return externalOf(
      words(head),
      kids.slice(kids.indexOf(head) + 1),
      scope,
      input,
    );

  const rest = kids.slice(kids.indexOf(head) + 1);
  const bare: any[] = [];
  for (const child of rest) {
    if (!isBareWord(child)) break;
    bare.push(child);
  }
  const wordsList = [words(head), ...bare.map(words)];
  const taken = longestName(wordsList, scope.defined);
  const name = taken.join(" ");
  const command = scope.defined.find(name);
  // A loop word is not a command to look up: it ends or restarts the turn.
  if (command === undefined && name === "break") throw new BreakForm();
  if (command === undefined && name === "continue") throw new ContinueForm();
  if (command === undefined) {
    // A value is never converted out here, so a name from that family is
    // refused under both of its words: the snippet is told which pair it
    // reached for, not that `to` is missing.
    const pair = `${name} ${wordsList[taken.length] ?? ""}`.trim();
    if (OUT_CONVERSION_NAMES.includes(pair))
      throw new NuError(
        `there is no command named ${JSON.stringify(pair)} in this environment`,
        "this environment reads a shape from its words — `from json`, `from csv` — and writes none: the answer comes back as rows",
      );
    throw new NuError(
      `there is no command named ${JSON.stringify(name)} in this environment`,
      knownNames(scope),
    );
  }

  const args = rest.slice(taken.length - 1);
  const positional: NuValue[] = [];
  const flags = new Map<string, NuValue | boolean>();
  // A switch takes no value, so the word after it is an argument of the command.
  // Which flags are switches comes from the command's own stated parameters: a
  // snippet's `open x.json --raw` and a tool's `search --limit 4` are the same shape
  // in the tree, and only the command knows which flag is which. A flag the command
  // never stated keeps the older rule, and takes the next word.
  const statedParams = command.params ?? [];
  const standsAlone = (flag: string): boolean => {
    const param = statedParams.find(
      (entry) => entry.name === flag || (entry.short ?? "") === flag,
    );
    return (
      param !== undefined &&
      SWITCH_TYPES.has((param.type ?? "").trim().toLowerCase())
    );
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg.type === "long_flag" || arg.type === "short_flag") {
      const flag = flagNameOf(arg);
      const written = flagValueOf(arg);
      const spelled = arg.type === "short_flag" ? `-${flag}` : `--${flag}`;
      // `--name=value` carries its value inside the flag, so nothing after it
      // is swallowed. A switch written that way only answers true or false.
      if (written !== null) {
        if (standsAlone(flag)) {
          const stated = written.text.trim();
          if (stated !== "true" && stated !== "false") {
            throw new NuError(
              `${spelled} takes no value`,
              `write ${spelled} on its own, or ${spelled}=true`,
            );
          }
          flags.set(flag, stated === "true");
        } else {
          flags.set(flag, await expressionOf(written, scope, null));
        }
        continue;
      }
      const next = args[index + 1];
      if (
        next !== undefined &&
        next.type !== "long_flag" &&
        next.type !== "short_flag" &&
        !standsAlone(flag)
      ) {
        flags.set(flag, await expressionOf(next, scope, null));
        index += 1;
      } else {
        flags.set(flag, true);
      }
      continue;
    }
    // A command that states a condition among its parameters is handed the words
    // of that condition, not their reading: the row it is weighed against only
    // exists once the command runs, and a shorthand like `where $it > 1` or
    // `where size > 1mb` names that row. A block, a closure, or a value the
    // snippet wrote outright is read where it stands.
    if (wantsCondition(command) && readsAsCondition(arg))
      positional.push(predicateClosure(arg, scope));
    else positional.push(await expressionOf(arg, scope, null));
  }

  return command.run(
    callOf(
      input ?? null,
      positional,
      flags,
      name || words(head),
      scope.options.commands,
      scope.options.onRead,
    ),
  );
}

// The parameter types that say "a condition over the row", however the command
// spells it.
const CONDITION_TYPES = new Set(["condition", "row-condition", "closure"]);

function wantsCondition(command: NuCommand): boolean {
  return (command.params ?? []).some((param) =>
    CONDITION_TYPES.has((param.type ?? "").trim().toLowerCase()),
  );
}

// The words that speak of the row a condition weighs: a comparison, a negation, a
// bare column word, the row's own name. A list, a string, a number is a value the
// snippet wrote outright, and is read where it stands.
const CONDITION_NODES = new Set([
  "binary_expression",
  "unary_expression",
  "not_expression",
  "parenthesized_expression",
  "identifier",
  "raw_identifier",
  "implied_identifier",
  "variable",
]);

function readsAsCondition(node: any): boolean {
  return CONDITION_NODES.has(node.type ?? "");
}

function isBareWord(node: any): boolean {
  return (
    node.type === "val_string" &&
    !node.children.some(
      (child: any) => child.type === '"' || child.type === "'",
    )
  );
}

// A word a caret call hands its program: the quotes the snippet wrote around
// it are gone, and everything between them is one argument.
const unquote = (text: string): string =>
  text.trim().replace(/^[\x27"]|[\x27"]$/g, "");

// Which words a caret call reads as a value rather than as a word. A value is
// read the way the snippet wrote it, so `^echo $name` and `^echo "two words"`
// each hand over one argument. Everything else is passed as spelled, flags
// included: a program reads its own flags, and this environment takes no vote on
// them.
const PROGRAM_WORDS = new Set([
  "val_string",
  "val_number",
  "val_variable",
  "val_bool",
  "val_nothing",
  "val_null",
  "val_filesize",
  "val_duration",
  "val_list",
  "val_record",
  "val_range",
  "expr_parentheses",
  "expr_parenthesized",
  "val_interpolated",
]);

/** The words a caret call hands its program. A value is read the way the snippet
 * wrote it, so it arrives as one word, spaces and all. Anything else is the word
 * as spelled — a flag keeps the dashes the snippet gave it — and only a group of
 * words is taken apart, into the words that stand in it.
 */
async function programWords(node: any, scope: Scope): Promise<string[]> {
  if (PROGRAM_WORDS.has(node.type))
    return [stringify(await expressionOf(node, scope, null))];
  const word = node.text.trim();
  if (word !== "" && !/\s/.test(word)) return [unquote(word)];
  const parts = named(node);
  if (parts.length === 0) return [unquote(word)];
  const found: string[] = [];
  for (const part of parts) found.push(...(await programWords(part, scope)));
  return found;
}

/** Starts the program a caret call named, and answers what it wrote. */
async function externalOf(
  asked: string,
  args: any[],
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  const name = unquote(asked);
  if (name === "")
    throw new NuError("a caret names no program", "`^bun run typecheck`");
  const argv: string[] = [];
  const push = (word: string): void => {
    if (argv.length >= MAX_PROGRAM_ARGS)
      throw new NuError(
        `^${name} takes more than ${String(MAX_PROGRAM_ARGS)} arguments`,
        "the program reads its own arguments; shape the value in the pipeline instead",
      );
    argv.push(word);
  };
  for (const arg of args)
    for (const word of await programWords(arg, scope)) push(word);
  return startExternal(
    { command: name, args: argv },
    input ?? null,
    scope.options.startProgram,
    scope.options.signal,
  );
}

async function whereOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  const predicate = named(node).find((child) =>
    ["where_predicate", "val_closure"].includes(child.type),
  );
  if (predicate === undefined)
    throw new NuError("`where` states nothing to keep");
  // The grammar spells a row condition as a `where_command` for every command
  // that takes one - `where`, `all`, `any` - so the word the snippet wrote is
  // what decides which command runs. Handing all of them to `where` made `all`
  // answer with the rows it kept instead of whether it keeps every one.
  const head = node.children.find(
    (child: any) =>
      child !== undefined &&
      !["where_predicate", "val_closure"].includes(child.type) &&
      child.text.trim() !== "",
  );
  const spelled = (head?.text ?? "where").trim();
  const wanted = scope.defined.find(spelled);
  if (wanted === undefined)
    throw new NuError(
      `there is no command named ${JSON.stringify(spelled)} in this environment`,
      knownNames(scope),
    );
  const closure =
    predicate.type === "val_closure"
      ? await expressionOf(predicate, scope, null)
      : await predicateClosure(predicate, scope);
  return await wanted.run(
    callOf(
      input ?? null,
      [closure],
      new Map(),
      spelled,
      scope.options.commands,
    ),
  );
}

/** `where size > 1mb` becomes a closure over the row it is handed. The row is the
 * condition own input, and it answers to `$it` as well, which is how Nushell
 * spells the row a shorthand condition reads. */
function predicateClosure(node: any, scope: Scope): NuValue {
  return {
    kind: "closure",
    params: ["$it"],
    call: async ([row]) => {
      const frame = new Map(scope.locals);
      // The row is bound under the name the reader looks up, which is the word
      // after the dollar: `variableOf` strips the dollar before it asks `locals`.
      // Binding `$it` bound a name no snippet could reach, so `where $it > 1`
      // refused the row it was standing on.
      frame.set("it", row ?? null);
      return predicateValue(node, { ...scope, locals: frame }, row ?? null);
    },
  };
}

/** One row condition, weighed against the row it stands on. The shape `where"
 * spells by hand — a column word, an operator, a value — is read here; anything
 * else, from `not ($it > 1)` to `a >= 1 and a <= 9`, runs as an expression and
 * has to answer true or false. */
async function predicateValue(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  const parts = node.children.filter((child: any) => child.text.trim() !== "");
  const operator = parts.find((child: any) => OPERATORS.has(child.text.trim()));
  if (operator === undefined) {
    const only = parts.find((child: any) => child.isNamed);
    if (only === undefined) throw new NuError("`where` states nothing to keep");
    return Boolean(await expressionOf(only, scope, input));
  }
  const at = parts.indexOf(operator);
  const before = parts.filter(
    (child: any, index: number) => index < at && child.isNamed,
  );
  const after = parts.filter(
    (child: any, index: number) => index > at && child.isNamed,
  );
  if (before.length === 0 || after.length !== 1)
    throw new NuError(
      "this `where` form is not one this environment runs",
      "where <column> <op> <value>, or where { |row| … }",
    );
  // A dotted column word arrives as several `path` siblings naming one path.
  const held =
    before.length === 1
      ? before[0]
      : {
          type: "path",
          text: before.map((child: any) => child.text).join(""),
          isNamed: true,
          children: before,
        };
  const compared = binary(
    node,
    await expressionOf(held, scope, input),
    await expressionOf(after[0], scope, input),
    operator.text.trim(),
  );
  if (typeof compared !== "boolean")
    throw new NuError("a row condition answers true or false");
  return compared;
}
async function binaryOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  const [left, right] = named(node);
  const operator = node.children
    .find((child: any) => OPERATORS.has(child.text.trim()))
    ?.text.trim();
  if (left === undefined || right === undefined || operator === undefined)
    throw new NuError("an expression is missing one of its sides");
  return binary(
    node,
    await expressionOf(left, scope, input),
    await expressionOf(right, scope, input),
    operator,
  );
}

function binary(
  node: any,
  left: NuValue,
  right: NuValue,
  operator: string,
): NuValue {
  switch (operator) {
    case "+":
      // Text joins and a list takes what it is handed; a number wants a number.
      if (typeof left === "string" && typeof right === "string")
        return left + right;
      if (isList(left) || isList(right))
        return listOf([...rowsOf(left), ...rowsOf(right)]);
      return numberPair(node, left, right, (a, b) => a + b);
    case "-":
      return numberPair(node, left, right, (a, b) => a - b);
    case "*":
      // Text and rows repeat by a count: `"ab" * 3`, and `[1 2] * 2`.
      if (typeof left === "string" && typeof right === "number")
        return right < 0 ? "" : left.repeat(right);
      if (isList(left) && typeof right === "number") {
        const rows = rowsOf(left);
        return listOf(
          Array.from({ length: Math.max(0, right) }, () => rows).flat(),
        );
      }
      return numberPair(node, left, right, (a, b) => a * b);
    case "/":
      return numberPair(node, left, right, (a, b) => a / b);
    case "//":
      return numberPair(node, left, right, (a, b) => Math.floor(a / b));
    case "%":
      return numberPair(node, left, right, (a, b) => a % b);
    case "**":
      return numberPair(node, left, right, (a, b) => a ** b);
    case "++":
      if (
        Array.isArray(left) ||
        (typeof left === "object" && left !== null && left.kind === "list")
      )
        return {
          kind: "list",
          items: [...(left as any).items, ...((right as any).items ?? [])],
        };
      if (typeof left === "string" && typeof right === "string")
        return left + right;
      throw new NuError("++ joins two lists or two strings");
    case "==":
      return same(left, right);
    case "!=":
      return !same(left, right);
    case "<":
      return order(node, left, right, "<");
    case ">":
      return order(node, left, right, ">");
    case "<=":
      return order(node, left, right, "<=");
    case ">=":
      return order(node, left, right, ">=");
    case "=~":
      return typeof left === "string" && new RegExp(String(right)).test(left);
    case "!~":
      return typeof left === "string" && !new RegExp(String(right)).test(left);
    // The glob words: `?` stands for one character, `*` for any run, and a
    // bracket holds a set of them.
    case "like":
      return typeof left === "string" && globMatch(String(right), left);
    case "not-like":
      return typeof left === "string" && !globMatch(String(right), left);
    case "mod":
      // Nushell's `mod` takes the sign of the divisor, not of the dividend:
      // `-5 mod 3` answers 1 and `5 mod -3` answers -1, where JavaScript's `%`
      // answers -2 and 2. Measured against nushell 0.117.0 across both signs —
      // `-5 mod 3` 1, `5 mod -3` -1, `-5 mod -3` -2, `-1 mod 3` 2 — which is the
      // floored form, and `(a % b + b) % b` is it.
      return numberPair(node, left, right, (a, b) => ((a % b) + b) % b);
    case "xor":
      return Boolean(left) !== Boolean(right);
    case "in":
      return hasMember(right, left);
    case "not-in":
      return !hasMember(right, left);
    case "has":
      return hasMember(left, right);
    case "not-has":
      return !hasMember(left, right);
    case "starts-with":
      return edgeOf(left, right, true);
    case "not-starts-with":
      return !edgeOf(left, right, true);
    case "ends-with":
      return edgeOf(left, right, false);
    case "not-ends-with":
      return !edgeOf(left, right, false);
    case "bit-and":
      return numberPair(node, left, right, (a, b) => a & b);
    case "bit-or":
      return numberPair(node, left, right, (a, b) => a | b);
    case "bit-xor":
      return numberPair(node, left, right, (a, b) => a ^ b);
    case "bit-shl":
      return numberPair(node, left, right, (a, b) => shifted(a, b, true));
    case "bit-shr":
      return numberPair(node, left, right, (a, b) => shifted(a, b, false));
    case "and":
      return Boolean(left) && Boolean(right);
    case "or":
      return Boolean(left) || Boolean(right);
    default:
      throw new NuError(`${operator} is not an operator this environment runs`);
  }
}

/** What stands inside a value: the rows of a list, the keys of a record, the
 * characters of text. `in` weighs the right side against the left and `has` the
 * other way round, which is the only difference between the two words. */
function hasMember(haystack: NuValue, needle: NuValue): boolean {
  if (isList(haystack))
    return haystack.items.some((item) => same(item, needle));
  if (isRecord(haystack))
    return haystack.entries.some(([key]) => key === String(needle));
  if (typeof haystack === "string") return haystack.includes(String(needle));
  return false;
}

/** `starts-with` and `ends-with`, over text and over rows. */
function edgeOf(left: NuValue, right: NuValue, fromStart: boolean): boolean {
  if (typeof left === "string" && typeof right === "string")
    return fromStart ? left.startsWith(right) : left.endsWith(right);
  if (isList(left) && isList(right)) {
    const held = fromStart
      ? left.items
      : left.items.slice(left.items.length - right.items.length);
    return (
      held.length >= right.items.length &&
      right.items.every((item, index) => same(held[index] as NuValue, item))
    );
  }
  throw new NuError(
    "starts-with and ends-with weigh text or rows",
    `got ${typeOf(left)} and ${typeOf(right)}`,
  );
}

/** A bit shift counts whole places; a fraction of one is no shift at all. */
function shifted(left: number, right: number, toTheLeft: boolean): number {
  if (!Number.isInteger(left) || !Number.isInteger(right))
    throw new NuError("a bit shift wants whole numbers", "1 bit-shl 3");
  return toTheLeft ? left * 2 ** right : Math.trunc(left / 2 ** right);
}

function numberPair(
  node: any,
  left: NuValue,
  right: NuValue,
  join: (a: number, b: number) => number | boolean,
): NuValue {
  if (typeof left !== "number" || typeof right !== "number")
    throw new NuError(
      `${JSON.stringify(node.type)} needs two numbers`,
      `got ${typeof left} and ${typeof right}`,
    );
  return join(left, right) as NuValue;
}

/** A glob weighed against text: one character for `?`, an entire run for `*`,
 *  and a bracket for a set of them. This is what `like` weighs by, and what a
 *  bare `match` arm weighs by. */
function globMatch(pattern: string, text: string): boolean {
  let source = "^";
  for (let at = 0; at < pattern.length; at += 1) {
    const step = pattern[at];
    if (step === "*") source += ".*";
    else if (step === "?") source += ".";
    else if (step === "[") {
      const close = pattern.indexOf("]", at + 1);
      if (close === -1) source += "\\[";
      else {
        const set = pattern.slice(at + 1, close);
        const body = set.startsWith("!") ? "^" + set.slice(1) : set;
        source += "[" + body.replace(/[\\\]^-]/g, (held) => "\\" + held) + "]";
        at = close;
      }
    } else source += step.replace(/[^A-Za-z0-9 ]/g, (held) => "\\" + held);
  }
  return new RegExp(source + "$").test(text);
}

/** The order two values hold: numbers by value, text by its own order. */
function order(
  node: any,
  left: NuValue,
  right: NuValue,
  operator: string,
): NuValue {
  if (typeof left === "string" && typeof right === "string") {
    if (operator === "<") return left < right;
    if (operator === "<=") return left <= right;
    if (operator === ">") return left > right;
    return left >= right;
  }
  if (typeof left !== "number" || typeof right !== "number")
    throw new NuError(
      `${JSON.stringify(operator)} compares two numbers or two strings`,
      `got ${typeof left} and ${typeof right}`,
    );
  if (operator === "<") return left < right;
  if (operator === "<=") return left <= right;
  if (operator === ">") return left > right;
  return left >= right;
}

function same(left: NuValue, right: NuValue): boolean {
  return sameValue(left, right);
}

async function stringOf(node: any, scope: Scope): Promise<string> {
  // Single quotes are text in Nushell: escapes, `$(…)` and all stay as written.
  if (node.children.some((child: any) => child.type === "'"))
    return node.children
      .filter((child: any) => child.type !== "'")
      .map((child: any) => child.text)
      .join("");
  // A bare word — `get name`, `from json`, `open x.json` — is its own text. It
  // reaches here with no children at all, so this test comes before the quoted
  // case: a bare word has no content node to read, and reading one is how every
  // unquoted argument silently became the empty string.
  if (!node.children.some((child: any) => child.type === '"'))
    return node.text.trim();
  const inner = node.children.filter((child: any) => child.type !== '"');
  if (inner.length === 0) return "";
  // A plain double-quoted string holds text, and a bracketed expression inside
  // it is text to this grammar — the same reading Nushell settled on. The
  // string that runs a pipeline is its own node, spelled with a dollar in
  // front of the quote, and interpolation lives there.
  let out = "";
  for (const child of inner) {
    if (child.type === "string_content")
      out += contentText(child, "escape_sequence");
    else if (child.type === "escape_sequence") out += unescapeText(child.text);
    else out += stringify(await expressionOf(child, scope, null));
  }
  return out;
}

async function variableOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  // `$env` and `$nu` are their own token in the grammar, not an identifier, and
  // the blank environment has neither: no process environment to read, no shell
  // to introspect. Naming them apart is the difference between "unknown name"
  // and the actual reason.
  const name = variableName(node);
  // A dollar with no name after it, and the word in, both reach for the value
  // the element arrived with: the row a block was handed, the failure a catch was
  // handed.
  if (name === "" || name === "in") return input ?? null;
  if (name === "env" || name === "nu")
    throw new NuError(
      `there is no $${name} in this environment`,
      name === "env"
        ? "this shell has no process environment; let binds the names a snippet needs"
        : "this shell does not report on itself",
    );
  if (!scope.locals.has(name))
    throw new NuError(
      `there is no name $${name} in this environment`,
      "let and mut bind one; there is no $env and no $nu",
    );
  const path = named(node).find((child) => child.type === "cell_path");
  const value = scope.locals.get(name) as NuValue;
  return path === undefined ? value : cellFor(value, pathOf(path));
}

function stringify(value: NuValue): string {
  if (value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  return JSON.stringify(value);
}

function knownNames(scope: Scope): string {
  const names = scope.defined.names();
  if (names.length === 0)
    return "there are no built-in commands in this environment";
  return `the built-in commands: ${names.slice(0, 12).join(", ")}${names.length > 12 ? `, … ${names.length - 12} more` : ""}`;
}

/** A def lives for this snippet only: the shared set is never written to. */
function childSet(parent: CommandSet, command: NuCommand): CommandSet {
  const extra = new Map<string, NuCommand>([[command.name, command]]);
  return {
    add: () => {
      throw new NuError("a snippet cannot register commands outside itself");
    },
    find: (name) => extra.get(name) ?? parent.find(name),
    names: () => [...new Set([...parent.names(), ...extra.keys()])].sort(),
  };
}
