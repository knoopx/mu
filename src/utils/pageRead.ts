import {
  ProgramCancelledError,
  ProgramMissingError,
  runProgram,
} from "./runProgram";
import { firstLine } from "./truncate";

const BROWSER_BIN = "obscura";

const PAGE_OUTPUT_BYTES = 4_000_000;

export type PageCommand = readonly string[];

export interface PageWords {
  missing(bin: string): Error;

  cancelled(): Error;

  failed(code: number | null, detail: string): Error;
}

export interface PageRead {
  url: string;

  command: PageCommand;

  subject: string;

  words: PageWords;

  bin?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function readPage({
  url,
  command,
  subject,
  words,
  bin = BROWSER_BIN,
  signal,
  timeoutMs,
}: PageRead): Promise<string> {
  const run = await runProgram({
    command: bin,
    args: ["fetch", url, "--quiet", ...command],
    subject,
    signal,
    timeoutMs,
    maxOutputBytes: PAGE_OUTPUT_BYTES,
  }).catch((error: unknown) => {
    if (error instanceof ProgramMissingError) throw words.missing(bin);
    if (error instanceof ProgramCancelledError) throw words.cancelled();
    throw error;
  });

  if (run.code !== 0) throw words.failed(run.code, firstLine(run.stderr));
  return run.stdout;
}

export function pageExitWords(
  label: string,
  code: number | null,
  detail: string,
): string {
  return detail === ""
    ? `${label} (exit ${code ?? "signal"}).`
    : `${label}: ${detail}`;
}
