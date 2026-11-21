import { dirname, isAbsolute, resolve } from "node:path";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";

export const pathOf = (path: string): string => {
  const trimmed = path.trim();
  return isAbsolute(trimmed) ? trimmed : resolve(trimmed);
};

export interface NamedPath {
  path: string;
  error: string;
}

export const namedPathOf = (input: string, maxPathChars: number): NamedPath => {
  const named = input.trim();
  if (named === "") return { path: "", error: "no file was named" };
  if (named.length > maxPathChars)
    return {
      path: "",
      error: `that path is ${String(named.length)} characters, longer than a path this tool takes`,
    };
  return { path: pathOf(named), error: "" };
};

export interface ReadWords {
  noun: string;

  maxBytes: number;

  tooBig: (bytes: number) => string;

  preflight?: (path: string) => string;
}

export interface TextFile {
  path: string;

  text: string;
  bytes: number;

  error: string;
}

const KILOBYTES = 1024;
const MEGABYTES = 1024 * KILOBYTES;

export const sizeRefusalOf = (
  bytes: number,
  maxBytes: number,
  noun: string,
  fix: string,
): string => {
  const unit = maxBytes >= MEGABYTES ? MEGABYTES : KILOBYTES;
  const word = unit === MEGABYTES ? "MB" : "KB";
  return (
    `that file is ${String(Math.round(bytes / unit))} ${word}, past the ` +
    `${String(Math.round(maxBytes / unit))} ${word} ${noun} is read at: ${fix}`
  );
};

const refused = (path: string, error: string): TextFile => ({
  path,
  text: "",
  bytes: 0,
  error,
});

const whyOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export async function readTextFile(
  input: string,
  maxPathChars: number,
  words: ReadWords,
  signal?: AbortSignal,
): Promise<TextFile> {
  const named = namedPathOf(input, maxPathChars);
  if (named.error !== "") return refused("", named.error);

  const file = named.path;

  const early = words.preflight?.(file) ?? "";
  if (early !== "") return refused(file, early);

  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(file);
  } catch (error: unknown) {
    return refused(file, `that file is not there: ${whyOf(error)}`);
  }

  if (info.isDirectory())
    return refused(
      file,
      `“${file}” is a directory — name one ${words.noun} file inside it`,
    );

  if (info.size > words.maxBytes) return refused(file, words.tooBig(info.size));

  if (signal?.aborted === true) return refused(file, "the read was stopped");

  try {
    const text = await readFile(file, "utf8");
    return { path: file, text, bytes: info.size, error: "" };
  } catch (error: unknown) {
    return refused(file, `that file could not be read: ${whyOf(error)}`);
  }
}

export async function writeTextFile(
  path: string,
  text: string,
): Promise<string> {
  try {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text, "utf8");
    return "";
  } catch (error: unknown) {
    return whyOf(error);
  }
}
