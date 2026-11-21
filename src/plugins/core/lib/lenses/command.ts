import type { CommandShape, Stage } from "./types";
import { basenameOf, tokensOf } from "./text";
import { programsOf, residentBashParser, type ProgramNode } from "./grammar";

const CONTROL_WORDS: ReadonlySet<string> = new Set([
  "do",
  "then",
  "else",
  "elif",
  "if",
  "while",
  "until",
  "for",
  "in",
  "time",
  "!",
  "case",
  "esac",
  "fi",
  "done",
  "{",
  "}",
  "(",
  ")",
]);

const QUIET_PROGRAMS: ReadonlySet<string> = new Set([
  "cd",
  "export",
  "set",
  "unset",
  "local",
]);

const SUBCOMMAND = /^[A-Za-z][A-Za-z0-9_-]*$/;

const isQuiet = (program: string): boolean => QUIET_PROGRAMS.has(program);

function stageOf(name: string, args: readonly string[]): Stage {
  const program = basenameOf(name);
  const first = args[0] ?? "";
  const sub =
    SUBCOMMAND.test(first) &&
    !first.startsWith("-") &&
    !QUIET_PROGRAMS.has(first)
      ? first
      : "";
  return { program, sub, args };
}

function lexicalStages(command: string): Stage[] {
  const stages: Stage[] = [];
  let heredoc: string | null = null;

  for (const line of command.split("\n")) {
    const trimmed = line.trim();
    if (heredoc !== null) {
      if (trimmed === heredoc) heredoc = null;
      continue;
    }
    const body = trimmed.replace(/#\s.*$/, "");
    const marker = /<<-?[ \t]*(['"]?)(\w+)\1/.exec(body);
    if (marker !== null) heredoc = marker[2] ?? null;
    if (body === "" || trimmed.startsWith("#")) continue;

    for (const chunk of chunksOf(body)) {
      const stage = stageFromChunk(chunk);
      if (stage !== null) stages.push(stage);
    }
  }
  return stages;
}

function chunksOf(line: string): string[] {
  const chunks: string[] = [];
  let current = "";
  let quote: string | null = null;
  let depth = 0;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i] ?? "";
    if (quote !== null) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    const next = line[i + 1] ?? "";
    const prev = line[i - 1] ?? " ";
    if ((char === "&" && next === "&") || (char === "|" && next === "|")) {
      i += 1;
      chunks.push(current);
      current = "";
      continue;
    }
    if (char === ";" || char === "|" || char === "\n") {
      chunks.push(current);
      current = "";
      continue;
    }

    if (char === "&" && /[\s(|;]/.test(prev) && /[\s|&)]|$/.test(next)) {
      chunks.push(current);
      current = "";
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") depth = Math.max(0, depth - 1);
    current += char;
  }
  chunks.push(current);
  return chunks.filter((chunk) => chunk.trim() !== "");
}

function stageFromChunk(chunk: string): Stage | null {
  const words = tokensOf(chunk);
  let index = 0;
  while (index < words.length) {
    const word = words[index] ?? "";
    if (CONTROL_WORDS.has(word)) {
      index += 1;
      continue;
    }

    if (/^\w+=/.test(word)) {
      index += 1;
      continue;
    }
    break;
  }
  const name = words[index];
  if (name === undefined || name === "") return null;
  const program = basenameOf(name);
  if (program === "" || QUIET_PROGRAMS.has(program)) return null;
  return stageOf(name, words.slice(index + 1));
}

const shapes = new Map<string, CommandShape>();

function remember(key: string, shape: CommandShape): CommandShape {
  shapes.set(key, shape);
  if (shapes.size > 64) {
    const oldest = shapes.keys().next();
    if (!oldest.done) shapes.delete(oldest.value);
  }
  return shape;
}

export const EMPTY_SHAPE: CommandShape = { stages: [], parsed: false };

export function commandShapeOf(command: string): CommandShape {
  const key = command;
  const cached = shapes.get(key);
  if (cached !== undefined) return cached;
  if (command.trim() === "") return remember(key, EMPTY_SHAPE);

  const parser = residentBashParser();
  if (parser !== null) {
    const found: ProgramNode[] | null = programsOf(parser, command);
    if (found !== null && found.length > 0)
      return remember(key, {
        stages: found
          .map((node) => stageOf(node.name, node.args))
          .filter((stage) => !isQuiet(stage.program)),
        parsed: true,
      });
  }
  return remember(key, lexicalShapeOf(command));
}

export function lexicalShapeOf(command: string): CommandShape {
  return {
    stages: lexicalStages(command).filter((stage) => !isQuiet(stage.program)),
    parsed: false,
  };
}

export interface FlagShape {
  value: ReadonlySet<string>;

  joined: RegExp;
}

export function operandsOf(stage: Stage, flags: FlagShape): string[] {
  const words: string[] = [];
  let skipValue = false;
  for (const arg of stage.args) {
    if (skipValue) {
      skipValue = false;
      continue;
    }
    if (flags.joined.test(arg)) continue;
    if (arg.startsWith("-")) {
      if (flags.value.has(arg.split("=")[0] ?? "")) skipValue = true;
      continue;
    }
    const word = arg.replace(/^['"]|['"]$/g, "");
    if (word !== "") words.push(word);
  }
  return words;
}

const stageWordsOf = (stage: Stage): string[] =>
  stage.sub === ""
    ? [stage.program]
    : [`${stage.program} ${stage.sub}`, stage.program];

export const commandWordsOf = (shape: CommandShape): string[] =>
  shape.stages.flatMap((stage) => stageWordsOf(stage));

export const programsIn = (shape: CommandShape): string[] =>
  shape.stages.map((stage) => stage.program);

export function lastStageOf(shape: CommandShape): Stage | null {
  for (let i = shape.stages.length - 1; i >= 0; i -= 1) {
    const stage = shape.stages[i];
    if (stage === undefined) continue;
    if (stage.program === "echo" || stage.program === "printf") continue;
    return stage;
  }
  return null;
}

export function runsOf(shape: CommandShape, word: string): boolean {
  const wanted = word.trim().toLowerCase();
  return commandWordsOf(shape).some((name) => name.toLowerCase() === wanted);
}

export function endsWithOf(shape: CommandShape, program: string): boolean {
  const last = lastStageOf(shape);
  return last !== null && last.program === program;
}
