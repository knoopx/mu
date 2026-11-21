import { GUARDED_FILE_TOOLS, MAX_GUARDED_BYTES } from "../../constants";
import {
  COMMAND_INPUT_KEYS,
  FILE_TEXT_INPUT_KEYS,
  PATH_INPUT_KEYS,
} from "../../../core/lib/agent/toolInput";
import type { SourceLanguage } from "../../../core/lib/languages/languages";
import { languageOfPath } from "../../../core/lib/languages/source";

export interface GuardedSource {
  tool: string;
  language: SourceLanguage;

  field: string;

  text: string;

  path?: string;
}

const COMMAND_LANGUAGES: Record<string, SourceLanguage> = {
  bash: "bash",
  shell: "bash",
  terminal: "bash",
  exec: "bash",
  run: "bash",
};

const normalizedTool = (toolName: string): string =>
  toolName.trim().toLowerCase();

const stringKey = (
  input: Record<string, unknown>,
  keys: readonly string[],
): { key: string; value: string } | null => {
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "string" && value.trim() !== "") return { key, value };
  }
  return null;
};

const usable = (text: string): boolean => text.length <= MAX_GUARDED_BYTES;

function textFieldsOf(
  input: Record<string, unknown>,
  keys: readonly string[],
): { field: string; text: string }[] {
  const fields: { field: string; text: string }[] = [];
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "string" && value.trim() !== "" && usable(value))
      fields.push({ field: key, text: value });
  }
  return fields;
}

function commandSources(
  tool: string,
  language: SourceLanguage,
  input: Record<string, unknown>,
): GuardedSource[] {
  return textFieldsOf(input, COMMAND_INPUT_KEYS).map((entry) => ({
    tool,
    language,
    field: entry.field,
    text: entry.text,
  }));
}

function fileSources(
  tool: string,
  input: Record<string, unknown>,
): GuardedSource[] {
  const path = stringKey(input, PATH_INPUT_KEYS);
  if (path === null) return [];
  const language = languageOfPath(path.value);
  if (language === null) return [];
  return textFieldsOf(input, FILE_TEXT_INPUT_KEYS).map((entry) => ({
    tool,
    language,
    field: entry.field,
    text: entry.text,
    path: path.value,
  }));
}

export function guardedSourcesOf(
  toolName: string,
  input: Record<string, unknown> | undefined,
): GuardedSource[] {
  if (input === undefined) return [];
  const tool = normalizedTool(toolName);

  const language = COMMAND_LANGUAGES[tool];
  if (language !== undefined) return commandSources(tool, language, input);
  if (GUARDED_FILE_TOOLS.includes(tool)) return fileSources(tool, input);
  return [];
}
