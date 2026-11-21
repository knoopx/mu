import { openFileInDefaultApp } from "../plugins/core/lib/files/openFile";
import type { FileOpenResult } from "../plugins/core/lib/files/openFile";
import { launchDefaultApp } from "../utils/launcher";

export type LinkOpener = (url: string) => void;

let linkOpener: LinkOpener | undefined;
function httpUrl(url: string): string {
  const trimmed = url.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Not a link: ${trimmed}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
    throw new Error(`Not a web link: ${trimmed}`);
  return parsed.href;
}

// A scheme is whatever stands before the first colon: a web address names one, and
// a path in this folder does not. A bare `C:`-style stem is read as a scheme, which
// is the honest answer for a link mu has no way to open.
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const webAddress = (link: string): boolean => /^https?:\/\//i.test(link);

/** What a link written inside a document really asks for. A document points at the
 * web, at the files of the folder it lives in — the picture a README draws — and at
 * a mark inside itself, and only the first two leave the page. */
export type DocumentTarget =
  | { kind: "web"; url: string }
  | { kind: "file"; path: string }
  | { kind: "page" }
  | { kind: "refused"; error: string };

export function documentTargetOf(link: string): DocumentTarget {
  const trimmed = link.trim();

  if (trimmed === "")
    return { kind: "refused", error: "the link names nothing" };

  if (trimmed.startsWith("#")) return { kind: "page" };

  if (SCHEME.test(trimmed))
    return webAddress(trimmed)
      ? { kind: "web", url: trimmed }
      : { kind: "refused", error: `not a web link: ${trimmed}` };

  return { kind: "file", path: trimmed };
}

async function openWebLink(url: string): Promise<FileOpenResult> {
  let link: string;
  try {
    link = httpUrl(url);
  } catch (error) {
    return { ok: false, error: reasonOf(error) };
  }

  if (linkOpener !== undefined) {
    linkOpener(link);
    return { ok: true };
  }

  const launched = await launchDefaultApp(link);
  return launched.ok
    ? { ok: true }
    : { ok: false, error: `could not open the link: ${launched.error}` };
}

/** A link a reader clicked in a document, opened however the thing it names is
 * opened: a web address in the browser, a file in this folder in the program that
 * holds that kind of file. Nothing throws — a click answers with an opened thing or
 * with the reason there is none, and the document states the reason. */
export async function openDocumentLink(link: string): Promise<FileOpenResult> {
  const target = documentTargetOf(link);

  if (target.kind === "refused") return { ok: false, error: target.error };
  if (target.kind === "page") return { ok: true };
  if (target.kind === "file")
    return openFileInDefaultApp(process.cwd(), target.path);

  return openWebLink(target.url);
}

export async function openExternal(url: string): Promise<void> {
  const result = await openWebLink(url);
  if (!result.ok)
    throw new Error(`${result.error ?? "the link would not open"} — ${url}`);
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
