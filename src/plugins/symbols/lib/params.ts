import { Type } from "typebox";

import { missing, toolResult } from "../../core/lib/agent/toolText";
import type { AgentToolResult } from "@earendil-works/pi-coding-agent";
import { buildIndex } from "./index";
import {
  DEFAULT_ROW_LIMIT,
  MAX_ROW_LIMIT,
  SYMBOL_KIND_ORDER,
} from "../constants";
import type { SymbolIndex } from "../types";

export const limitParam = (unit: string) =>
  Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: MAX_ROW_LIMIT,
      description: `How many ${unit} to return (default ${String(
        DEFAULT_ROW_LIMIT,
      )}, maximum ${String(MAX_ROW_LIMIT)}).`,
    }),
  );

export const KIND_VOCABULARY = SYMBOL_KIND_ORDER.join(", ");

export const kindParam = () =>
  Type.Optional(
    Type.String({
      description: `Keep only this kind of definition — one of ${KIND_VOCABULARY}. Empty keeps every kind.`,
    }),
  );

export const pathParam = (what: string) =>
  Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description: `The file to read, project-relative (e.g. \`src/plugins/vcs/lib/ops.ts\`)${what}.`,
  });

export const nameParam = () =>
  Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "The name to look for, exactly as it is written in the source. Case-sensitive: a name typed with the wrong case answers nothing.",
  });

export const namedOf = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

export function openScan(): { root: string; elapsedMs: () => number } {
  const started = performance.now();
  return {
    root: process.cwd(),
    elapsedMs: () => Math.round(performance.now() - started),
  };
}

export async function namedScan<Details>(
  asked: unknown,
  blank: (name: string, problem: string) => Details,
): Promise<
  | {
      refused: Details;
    }
  | OpenedScan
> {
  const { root, elapsedMs } = openScan();
  const name = namedOf(asked);
  if (name === "") return { refused: blank(name, missing("name")) };
  return { name, root, index: await buildIndex(root), elapsedMs };
}

export interface OpenedScan {
  name: string;
  root: string;
  index: SymbolIndex;
  elapsedMs: () => number;
}

export async function openedScan<Details>(
  asked: unknown,
  blank: (name: string, problem: string) => Details,
): Promise<{ refused: AgentToolResult<Details> } | OpenedScan> {
  const opened = await namedScan(asked, blank);
  if ("refused" in opened)
    return { refused: toolResult(missing("name"), opened.refused) };
  return opened;
}
