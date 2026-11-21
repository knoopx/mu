import { execFile } from "node:child_process";

export interface ClipboardBytes {
  data: Buffer;

  mimeType: string;
}

export type ClipboardSource = "clipboard" | "selection";

const SOURCES: ClipboardSource[] = ["clipboard", "selection"];

const LIST_TIMEOUT_MS = 1000;
const READ_TIMEOUT_MS = 5000;
const MAX_CLIPBOARD_BYTES = 64 * 1024 * 1024;

const PREFERRED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/tiff",
];

const PREFERRED_TEXT_TYPES = [
  "text/plain;charset=utf-8",
  "text/plain",
  "UTF8_STRING",
  "TEXT",
  "STRING",
];

export interface ClipboardRun {
  bytes: Buffer;

  missing: boolean;
}

export type ClipboardRunner = (
  command: string,
  args: string[],
  timeoutMs: number,
) => Promise<ClipboardRun>;

export interface ClipboardAnswer<T> {
  value: T | null;

  noCommand: boolean;

  fromSelection: boolean;
}

function baseType(mimeType: string): string {
  return (mimeType.split(";")[0] ?? mimeType).trim().toLowerCase();
}

function candidates(
  types: string[],
  preferred: string[],
  prefix: string,
): string[] {
  const list = types.map((type) => type.trim()).filter(Boolean);

  const named = preferred.flatMap((want) =>
    list.filter((type) => baseType(type) === want.toLowerCase()),
  );
  const rest = list.filter(
    (type) =>
      baseType(type).startsWith(prefix) &&
      !named.some((same) => baseType(same) === baseType(type)),
  );
  return [...new Set([...named, ...rest])];
}

interface ClipboardCommand {
  command: string;

  offerArgs: Record<ClipboardSource, string[]>;

  typeArgs: (
    source: ClipboardSource,
    type: string,
    trimNewline: boolean,
  ) => string[];
}

const TOOLS: ClipboardCommand[] = [
  {
    command: "wl-paste",
    offerArgs: {
      clipboard: ["--list-types"],
      selection: ["--list-types", "--primary"],
    },
    typeArgs: (source, type, trimNewline) => [
      "--type",
      type,
      ...(trimNewline ? ["--no-newline"] : []),
      ...(source === "selection" ? ["--primary"] : []),
    ],
  },
  {
    command: "xclip",
    offerArgs: {
      clipboard: ["-selection", "clipboard", "-t", "TARGETS", "-o"],
      selection: ["-selection", "primary", "-t", "TARGETS", "-o"],
    },
    typeArgs: (source, type) => [
      "-selection",
      source === "selection" ? "primary" : "clipboard",
      "-t",
      type,
      "-o",
    ],
  },
];

interface Offer {
  tool: ClipboardCommand;

  source: ClipboardSource;

  types: string[];
}

const runProgram: ClipboardRunner = (command, args, timeoutMs) =>
  new Promise((resolve) => {
    execFile(
      command,
      args,
      {
        encoding: "buffer",
        timeout: timeoutMs,
        maxBuffer: MAX_CLIPBOARD_BYTES,
      },
      (err, stdout) => {
        if (err !== null && stdout.length === 0) {
          resolve({
            bytes: Buffer.alloc(0),
            missing: (err as NodeJS.ErrnoException).code === "ENOENT",
          });
        } else resolve({ bytes: stdout, missing: false });
      },
    );
  });

async function readOffers(
  run: ClipboardRunner,
  source: ClipboardSource,
): Promise<{ offers: Offer[]; noCommand: boolean }> {
  const offers: Offer[] = [];
  let asked = false;
  for (const tool of TOOLS) {
    const out = await run(
      tool.command,
      tool.offerArgs[source],
      LIST_TIMEOUT_MS,
    );
    if (out.missing) continue;
    asked = true;
    const types = out.bytes.toString("utf-8").split(/\s+/).filter(Boolean);
    if (types.length === 0) continue;
    offers.push({ tool, source, types });

    break;
  }
  return { offers, noCommand: !asked };
}

async function readBytes(
  run: ClipboardRunner,
  offer: Offer,
  preferred: string[],
  prefix: string,
  trimNewline: boolean,
): Promise<{ bytes: Buffer; type: string } | null> {
  for (const type of candidates(offer.types, preferred, prefix)) {
    const got = await run(
      offer.tool.command,
      offer.tool.typeArgs(offer.source, type, trimNewline),
      READ_TIMEOUT_MS,
    );
    if (got.bytes.length > 0) return { bytes: got.bytes, type };
  }
  return null;
}

async function imageOf(
  run: ClipboardRunner,
  offer: Offer,
): Promise<ClipboardBytes | null> {
  const got = await readBytes(
    run,
    offer,
    PREFERRED_IMAGE_TYPES,
    "image/",
    true,
  );
  if (got === null) return null;
  return { data: got.bytes, mimeType: baseType(got.type) };
}

async function textOf(
  run: ClipboardRunner,
  offer: Offer,
): Promise<string | null> {
  const got = await readBytes(run, offer, PREFERRED_TEXT_TYPES, "text/", false);
  if (got === null) return null;
  const text = got.bytes.toString("utf-8");

  if (offer.source === "selection" && text.trim().length === 0) return null;
  return text;
}

async function readKind<T>(
  run: ClipboardRunner,
  kind: (offer: Offer) => Promise<T | null>,
): Promise<ClipboardAnswer<T>> {
  let noCommand = true;
  for (const source of SOURCES) {
    const found = await readOffers(run, source);
    noCommand = noCommand && found.noCommand;
    for (const offer of found.offers) {
      const value = await kind(offer);
      if (value !== null) {
        return {
          value,
          noCommand: false,
          fromSelection: source === "selection",
        };
      }
    }
    if (found.offers.length > 0 || found.noCommand) break;
  }
  return { value: null, noCommand, fromSelection: false };
}

export function readClipboardImage(
  run: ClipboardRunner = runProgram,
): Promise<ClipboardAnswer<ClipboardBytes>> {
  return readKind(run, (offer) => imageOf(run, offer));
}

export function readClipboardText(
  run: ClipboardRunner = runProgram,
): Promise<ClipboardAnswer<string>> {
  return readKind(run, (offer) => textOf(run, offer));
}
