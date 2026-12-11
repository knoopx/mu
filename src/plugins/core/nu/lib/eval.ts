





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

  
  onRead?: (path: string) => void;

  
  signal?: AbortSignal;

  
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





const BOOLEAN_RANKS = new Map<string, number>([
  ["and", 50],
  ["xor", 45],
  ["or", 40],
]);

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





const flagNameOf = (node: any): string => {
  const marker = node.children.find(
    (child: any) =>
      child.type === "long_flag_identifier" ||
      child.type === "short_flag_identifier",
  );
  return marker === undefined ? "" : marker.text.trim();
};


const flagValueOf = (node: any): any | null => {
  const at = node.children.findIndex((child: any) => child.type === "=");
  if (at < 0) return null;
  const value = node.children.slice(at + 1).find((child: any) => child.isNamed);
  return value === undefined ? null : value;
};


const SWITCH_TYPES = new Set(["bool", "boolean", "switch"]);

const words = (node: any): string => node.text.trim();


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


const LOOP_KEYWORDS = new Set(["while", "loop"]);


function pipeFollows(node: any): boolean {
  const siblings: any[] = node.parent?.children ?? [];
  
  
  const at = siblings.findIndex((child: any) => child.id === node.id);
  const next = siblings[at + 1];
  return (
    next !== undefined &&
    next.type === "ERROR" &&
    next.children.some((child: any) => child.type === "|")
  );
}


export function loopInPipelineOf(tree: any): string | null {
  const held: string[] = [];
  const visit = (node: any): void => {
    const type = String(node.type ?? "");
    if (LOOP_KEYWORDS.has(type)) {
      const parent = node.parent;
      
      
      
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


async function pipelineOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  // `||` reads as two pipes back to back, so the pipeline holds a far half that
  // is neither fed by nor feeding the near one. Split it before any element runs,
  // or both halves run and the breaker decides nothing.
  const kids: any[] = node.children;
  const split = doubleBarOf(kids);
  if (split !== null) {
    const near = await pipelineRangeOf(node, scope, input, 0, split);
    if (holds(near)) return near;
    return pipelineRangeOf(node, scope, input, split + 2, kids.length);
  }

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

/** Where two pipes stand back to back, or nothing when no pipe is doubled. */
const doubleBarOf = (kids: any[]): number | null => {
  for (let at = 0; at + 1 < kids.length; at += 1)
    if (kids[at].type === "|" && kids[at + 1].type === "|") return at;
  return null;
};

/** The elements of a pipeline between two children, run in order. */
async function pipelineRangeOf(
  node: any,
  scope: Scope,
  input: NuValue,
  from: number,
  to: number,
): Promise<NuValue> {
  let current = input;
  for (const element of node.children.slice(from, to)) {
    if (element.type !== "pipe_element") continue;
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
  
  
  
  
  if (/^(stmt|ctrl)_/.test(String(node.type ?? "")))
    return statementOf(node, scope, input);
  return expressionOf(node, scope, input);
}


function walked(value: NuValue, paths: readonly any[]): NuValue {
  return paths.reduce((current, path) => cellFor(current, pathOf(path)), value);
}


const WEARS_PATH_INSIDE = new Set(["val_variable", "val_cellpath"]);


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
      
      
      if (input === null || input === undefined)
        throw new NuError(
          "a column word stands outside a row",
          "where { |row| $row.name }",
        );
      return cellFor(input, columnSteps(node));
    case "where_predicate":
      return await predicateValue(node, scope, input);
    case "val_number":
      
      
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
      
      
      
      return cellPathOf(pathOf(node));
    case "val_list": {
      const items: NuValue[] = [];
      for (const child of named(node)
        .flatMap((child) =>
          child.type === "list_body" ? named(child) : [child],
        )
        .filter((child) => child.type !== "val_comment")) {
        
        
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
  
  
  
  const body = statementsOf(node);
  const written = scope.locals;
  return {
    kind: "closure",
    params,
    call: (args: NuValue[]) => {
      
      
      
      const frame = new Map(written);
      params.forEach((name, index) => frame.set(name, args[index] ?? null));
      
      
      return runBody(body, { ...scope, locals: frame }, args[0] ?? null);
    },
  };
}


function statementsOf(node: any): any[] {
  const held = named(node).filter((child: any) => child !== undefined);
  const wrapped = held.find(
    (child: any) => child.type === "block" || child.type === "val_closure",
  );
  if (wrapped !== undefined) return statementsOf(wrapped);
  return held.filter((child: any) => child.type !== "parameter_pipes");
}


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
  
  
  for (const name of defaults.keys())
    if (!params.includes(name)) params.push(name);
  
  
  
  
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
          
          
          frame.set(
            parameter,
            typeof written === "string"
              ? await readDefault(written, scope, frame)
              : await expressionOf(written, { ...scope, locals: frame }, null),
          );
        
        else frame.set(parameter, call.input);
      }
      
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
        
        
        if (cause instanceof ReturnForm) return cause.value;
        throw cause;
      }
    },
  });
  return null;
}

// The two breakers Nushell spells between two commands. The grammar reads them
// as words of the command they stand after, so `^kill 1 && ^tela render` arrives
// here as one command holding `&&`, `^tela` and `render` among its arguments —
// and the program is handed all of them. `commandOf` splits on them first.
const BREAKERS = new Set(["&&", "||"]);

/** What a breaker reads as a yes: anything but nothing and false. */
const holds = (value: NuValue): boolean =>
  !(value === null || value === undefined || value === false);

async function commandOf(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  if (node.type === "where_command") return whereOf(node, scope, input);

  const kids = named(node);
  const head = kids.find((child) => child.type === "cmd_identifier");
  if (head === undefined) throw new NuError("a command has no name here");
  const rest = kids.slice(kids.indexOf(head) + 1);

  const cut = rest.findIndex((child) => BREAKERS.has(child.text.trim()));
  if (cut === -1)
    return commandOfWords(
      words(head),
      rest,
      scope,
      input,
      caretOf(node, Number.POSITIVE_INFINITY),
    );

  const breaker = rest[cut].text.trim();
  const left = await commandOfWords(
    words(head),
    rest.slice(0, cut),
    scope,
    input,
    caretOf(node, rest[cut].startIndex),
  );

  // The far side of a breaker is not a command node: the grammar is still reading
  // the near side's arguments, so `^tela` arrives as the word `"^tela"`. Read it
  // off the words, caret and all.
  const far = farSideOf(node, rest.slice(cut + 1), rest[cut]);
  if (far === null)
    throw new NuError(
      `'${breaker}' states no command after it`,
      "`^echo one && ^echo two` starts the second program only when the first answered something",
    );
  // The breaker is a circuit, not a comma: `&&` runs the far side only when the
  // near side answered, `||` only when it did not. Either way the snippet's
  // answer is the side that ran last.
  if (holds(left) !== (breaker === "&&")) return left;
  return commandOfWords(far.head, far.args, scope, input, far.caret);
}

/** The command a breaker is followed by, read off the words the grammar left of
 * it: a caret on the far side is a word of its own, and the program is the word
 * under it. */
const farSideOf = (
  node: any,
  right: any[],
  breakerNode: any,
): { head: string; args: any[]; caret: boolean } | null => {
  const first = right[0];
  if (first === undefined) return null;
  if (first.type === "cmd_identifier")
    return {
      head: words(first),
      args: right.slice(1),
      caret: caretOf(node, breakerNode.startIndex),
    };
  if (first.type !== "val_string") return null;
  const text = first.text.trim();
  if (text.startsWith("^"))
    return { head: text.slice(1), args: right.slice(1), caret: true };
  return { head: text, args: right.slice(1), caret: false };
};

/** True when a caret stands before `limit` among the command's children: the
 * caret that belongs to the side of the breaker it stands on. */
const caretOf = (node: any, limit: number): boolean =>
  node.children.some(
    (child: any) => child.text === "^" && child.startIndex < limit,
  );

async function commandOfWords(
  head: string,
  rest: any[],
  scope: Scope,
  input: NuValue,
  caret: boolean,
): Promise<NuValue> {
  if (caret) return externalOf(head, rest, scope, input);

  const bare: any[] = [];
  for (const child of rest) {
    if (!isBareWord(child)) break;
    bare.push(child);
  }
  const wordsList = [head, ...bare.map(words)];
  const taken = longestName(wordsList, scope.defined);
  const name = taken.join(" ");
  const command = scope.defined.find(name);
  
  if (command === undefined && name === "break") throw new BreakForm();
  if (command === undefined && name === "continue") throw new ContinueForm();
  if (command === undefined) {
    
    
    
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



const CONDITION_TYPES = new Set(["condition", "row-condition", "closure"]);

function wantsCondition(command: NuCommand): boolean {
  return (command.params ?? []).some((param) =>
    CONDITION_TYPES.has((param.type ?? "").trim().toLowerCase()),
  );
}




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



const unquote = (text: string): string =>
  text.trim().replace(/^[\x27"]|[\x27"]$/g, "");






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


function predicateClosure(node: any, scope: Scope): NuValue {
  return {
    kind: "closure",
    params: ["$it"],
    call: async ([row]) => weighedOn(node, scope, row ?? null),
  };
}


function rankOf(child: any): number | undefined {
  return child.isNamed ? undefined : BOOLEAN_RANKS.get(child.text.trim());
}


async function weighedOn(
  node: any,
  scope: Scope,
  row: NuValue,
): Promise<NuValue> {
  const verdict = await climb(
    rowScope(scope, row),
    row,
    node.children.filter((child: any) => child.text.trim() !== ""),
    0,
  );
  if (verdict === undefined)
    throw new NuError("`where` states nothing to keep");
  if (typeof verdict !== "boolean")
    throw new NuError("a row condition answers true or false");
  return verdict;
}


function rowScope(scope: Scope, row: NuValue): Scope {
  const frame = new Map(scope.locals);
  frame.set("$it", row);
  frame.set("it", row);
  return { ...scope, locals: frame };
}


async function climb(
  scope: Scope,
  row: NuValue,
  parts: any[],
  rank: number,
): Promise<NuValue | undefined> {
  const ranks = parts.map((child: any) => rankOf(child));
  
  const at = ranks.findIndex(
    (value: number | undefined) => (value ?? -1) >= rank,
  );
  
  if (at < 0) return operandOf(scope, row, parts);
  const left = await operandOf(scope, row, parts.slice(0, at));
  const right = await operandOf(scope, row, parts.slice(at + 1));
  if (left === undefined || right === undefined) return undefined;
  return binary(parts[at], left, right, parts[at].text.trim());
}


async function operandOf(
  scope: Scope,
  row: NuValue,
  parts: any[],
): Promise<NuValue | undefined> {
  if (parts.length === 0) return undefined;
  if (parts.length === 1 && parts[0].type !== "where_predicate")
    return expressionOf(parts[0], scope, row);
  const held =
    parts.length === 1 && parts[0].type === "where_predicate"
      ? parts[0].children.filter((child: any) => child.text.trim() !== "")
      : parts;
  const ranks = held.map((child: any) => rankOf(child));
  
  if (ranks.some((value: number | undefined) => value !== undefined))
    return climb(scope, row, held, 0);
  const compared = await comparisonOf(scope, row, held);
  return compared === undefined ? expressionOf(held[0], scope, row) : compared;
}


async function comparisonOf(
  scope: Scope,
  row: NuValue,
  parts: any[],
): Promise<NuValue | undefined> {
  const operator = parts.find(
    (child: any) => !child.isNamed && OPERATORS.has(child.text.trim()),
  );
  if (operator === undefined) return undefined;
  const at = parts.indexOf(operator);
  const before = parts.slice(0, at).filter((child: any) => child.isNamed);
  const after = parts.slice(at + 1).filter((child: any) => child.isNamed);
  if (before.length === 0 || after.length !== 1)
    throw new NuError(
      "this `where` form is not one this environment runs",
      "where <column> <op> <value>, or where { |row| … }",
    );
  
  const held =
    before.length === 1
      ? before[0]
      : {
          type: "path",
          text: before.map((child: any) => child.text).join(""),
          isNamed: true,
          children: before,
        };
  return binary(
    operator,
    await expressionOf(held, scope, row),
    await expressionOf(after[0], scope, row),
    operator.text.trim(),
  );
}


async function predicateValue(
  node: any,
  scope: Scope,
  input: NuValue,
): Promise<NuValue> {
  const parts = node.children.filter((child: any) => child.text.trim() !== "");
  if (parts.some((child: any) => rankOf(child) !== undefined))
    return weighedOn(node, scope, input);
  const only = parts.find((child: any) => child.isNamed);
  if (only === undefined) throw new NuError("`where` states nothing to keep");
  return Boolean(await expressionOf(only, scope, input));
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
      
      if (typeof left === "string" && typeof right === "string")
        return left + right;
      if (isList(left) || isList(right))
        return listOf([...rowsOf(left), ...rowsOf(right)]);
      return numberPair(node, left, right, (a, b) => a + b);
    case "-":
      return numberPair(node, left, right, (a, b) => a - b);
    case "*":
      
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
    
    
    case "like":
      return typeof left === "string" && globMatch(String(right), left);
    case "not-like":
      return typeof left === "string" && !globMatch(String(right), left);
    case "mod":
      
      
      
      
      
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


function hasMember(haystack: NuValue, needle: NuValue): boolean {
  if (isList(haystack))
    return haystack.items.some((item) => same(item, needle));
  if (isRecord(haystack))
    return haystack.entries.some(([key]) => key === String(needle));
  if (typeof haystack === "string") return haystack.includes(String(needle));
  return false;
}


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
  
  if (node.children.some((child: any) => child.type === "'"))
    return node.children
      .filter((child: any) => child.type !== "'")
      .map((child: any) => child.text)
      .join("");
  
  
  
  
  if (!node.children.some((child: any) => child.type === '"'))
    return node.text.trim();
  const inner = node.children.filter((child: any) => child.type !== '"');
  if (inner.length === 0) return "";
  
  
  
  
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
  
  
  
  
  const name = variableName(node);
  
  
  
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
