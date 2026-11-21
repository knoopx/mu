import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";

import {
  MAX_DESCRIPTION_CHARS,
  MAX_PROMPT_COMMANDS,
  PROMPT_DIRS,
} from "../constants";

/** A name the palette can type, and the session can match against a template. */
const TEMPLATE_NAME = /^[A-Za-z0-9][A-Za-z0-9._:+-]*$/;

export interface PromptFile {
  name: string;

  description: string;

  /** The words the agent is sent when the prompt runs: the file under its front matter. */
  body: string;

  /** The folder it was read from, as the plugin names it: `.pi/prompts`. */
  dir: string;

  filePath: string;
}

interface MarkdownEntry {
  name: string;

  filePath: string;
}

/** The block pi reads as front matter, and the body it leaves standing. */
function frontOf(text: string): { front: string; body: string } {
  const normalized = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
  if (!normalized.startsWith("---"))
    return { front: "", body: normalized.trim() };

  const end = normalized.indexOf("\n---", 3);
  if (end === -1) return { front: "", body: normalized };
  return {
    front: normalized.slice(4, end),
    body: normalized.slice(end + 4).trim(),
  };
}

function fieldsOf(front: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const line of front.split("\n")) {
    const at = line.indexOf(":");
    if (at <= 0) continue;
    const key = line.slice(0, at).trim().toLowerCase();
    if (key === "") continue;
    fields.set(
      key,
      line
        .slice(at + 1)
        .trim()
        .replace(/^["']|["']$/g, ""),
    );
  }
  return fields;
}

/** What a file says it does when it wrote no description: its first line. */
function firstLineOf(body: string): string {
  for (const line of body.split("\n")) {
    const text = line.trim();
    if (text === "") continue;
    return text.length > MAX_DESCRIPTION_CHARS
      ? `${text.slice(0, MAX_DESCRIPTION_CHARS)}…`
      : text;
  }
  return "";
}

function isMarkdown(filePath: string, name: string): boolean {
  if (!name.endsWith(".md")) return false;
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function markdownOf(dir: string): MarkdownEntry[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .map((entry) => ({
      name: entry.name,
      filePath: join(dir, entry.name),
    }))
    .filter((entry) => isMarkdown(entry.filePath, entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function templateOf(entry: MarkdownEntry, dir: string): PromptFile | null {
  const name = basename(entry.name, ".md");
  if (!TEMPLATE_NAME.test(name)) return null;

  let text: string;
  try {
    text = readFileSync(entry.filePath, "utf8");
  } catch {
    return null;
  }

  const { front, body } = frontOf(text);
  const fields = fieldsOf(front);
  return {
    name,
    description: fields.get("description") ?? firstLineOf(body),
    body,
    dir,
    filePath: entry.filePath,
  };
}

function templatesIn(dir: string, label: string): PromptFile[] {
  if (!existsSync(dir)) return [];
  const found: PromptFile[] = [];
  for (const entry of markdownOf(dir)) {
    const template = templateOf(entry, label);
    if (template !== null) found.push(template);
  }
  return found;
}

/**
 * The prompt files of both folders, in the order the folders are read.
 *
 * A name both folders write is answered by the first folder, which is the
 * order pi expands a typed template in.
 */
export function readTemplates(root: string): PromptFile[] {
  const found: PromptFile[] = [];
  const seen = new Set<string>();
  for (const folder of PROMPT_DIRS) {
    for (const template of templatesIn(join(root, folder), folder)) {
      const key = template.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(template);
      if (found.length >= MAX_PROMPT_COMMANDS) return found;
    }
  }
  return found;
}
