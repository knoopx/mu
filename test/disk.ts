// The disk every test sees. No test makes a folder on the machine that runs it:
// the filesystem is a volume in memory, holding the folders the app calls home
// and the WebAssembly the app's parsers run on, and nothing else.
import { memfs } from "memfs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const asset = createRequire(import.meta.url);
const volume = memfs().fs;

/** The one tree a test may name, and everything the app calls home. */
export const FAKE_ROOT = "/mu";
export const FAKE_HOME = `${FAKE_ROOT}/home/dana`;
export const FAKE_CONFIG = `${FAKE_HOME}/.config`;
export const FAKE_STATE = `${FAKE_HOME}/.local/state`;
export const FAKE_DATA = `${FAKE_HOME}/.local/share`;
export const FAKE_CACHE = `${FAKE_HOME}/.cache`;
export const FAKE_TMP = `${FAKE_ROOT}/tmp`;

/** The machine's own temp folder, named before the test run points TMPDIR at
 * the volume. A reader bound to the machine's disk — DuckDB's engine — takes
 * its probe files here, because the volume is no sight it has. */
export const MACHINE_TMP = tmpdir();
export const FAKE_AGENT = `${FAKE_HOME}/.pi/agent`;

export const HOME_FOLDERS = [
  FAKE_ROOT,
  FAKE_HOME,
  FAKE_CONFIG,
  FAKE_STATE,
  FAKE_DATA,
  FAKE_CACHE,
  FAKE_TMP,
  FAKE_AGENT,
] as const;

/** Bytes the app reads out of its own packages. They are seeded at the path the
 * app resolves, so reading one off the volume answers as the disk does. */
const PACKAGED = [
  "web-tree-sitter/web-tree-sitter.wasm",
  "@lumis-sh/wasm-nushell/tree-sitter-nushell.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-bash.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-cpp.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-c-sharp.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-css.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-go.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-ini.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-java.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-javascript.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-php.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-powershell.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-python.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-regex.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-ruby.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-rust.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-tsx.wasm",
  "@vscode/tree-sitter-wasm/wasm/tree-sitter-typescript.wasm",
  "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm",
] as const;

export interface FakeDisk {
  /** A file the volume holds, with whatever a test wants in it. */
  hold: (path: string, contents: string | Uint8Array) => void;
  /** A folder, and the ones above it. */
  holdFolder: (path: string) => void;
  /** A file or folder the volume holds, gone. */
  drop: (path: string) => void;
  /** What the volume holds, as paths: a test can name its own mess. */
  paths: () => string[];
  /** A folder this file's own, empty, and never shared with another file. */
  folder: (label: string) => string;
}

export const fakeDisk: FakeDisk = {
  hold: (path, contents) => {
    volume.mkdirSync(parentOf(path), { recursive: true });
    volume.writeFileSync(path, contents);
  },
  holdFolder: (path) => {
    volume.mkdirSync(path, { recursive: true });
  },
  drop: (path) => {
    volume.rmSync(path, { recursive: true, force: true });
  },
  paths: () => {
    const found: string[] = [];
    const walk = (at: string): void => {
      for (const entry of volume.readdirSync(at, {
        withFileTypes: true,
      }) as unknown as { name: string; isDirectory: () => boolean }[]) {
        const child = at === "/" ? `/${entry.name}` : `${at}/${entry.name}`;
        found.push(child);
        if (entry.isDirectory()) walk(child);
      }
    };
    walk("/");
    return found;
  },
  folder: (label) => {
    made += 1;
    const path = `${FAKE_TMP}/${label}-${String(made)}`;
    volume.mkdirSync(path, { recursive: true });
    return path;
  },
};

let made = 0;

// The machine's own fs, taken by the loader no test mock covers, while the
// module stands up: a test that must touch the machine's disk — DuckDB's
// engine reads it — asks it here. The volume's own bytes above are read off
// the real module the run hands in, before any mock stands.
const shipped = createRequire(import.meta.url)("node:fs") as typeof import("node:fs");

export function shippedDisk(): typeof import("node:fs") {
  return shipped;
}

function parentOf(path: string): string {
  const cut = path.lastIndexOf("/");
  return cut <= 0 ? "/" : path.slice(0, cut);
}

// One token per test file: the in-memory databases below are named, and the name
// is shared by the whole process, so a file's own databases carry its token.
const GRAPH = Math.random().toString(36).slice(2, 8);

/** A database file on the machine's temp disk, answering to one name. The
 * sqlite engine is native and reads the machine's disk, so the volume is no
 * sight it has. The same name opened twice is the same database — which is
 * what a migration replay or a second window needs — and the token of this
 * run keeps an earlier run's rows out of it. */
export function memoryDatabase(name: string): string {
  return join(MACHINE_TMP, `${name}-${GRAPH}.db`);
}

/** Takes away the machine-disk database a name stands at, WAL sidecars and
 * all, so the next test starts empty: a file left standing is rows the next
 * test did not write. */
export function releaseMemoryDatabase(name: string): void {
  const at = memoryDatabase(name);
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      shipped.rmSync(at + suffix, { force: true });
    } catch {}
  }
}

/** The volume's own `node:fs`, ready to hand to a test file's module graph. */
export function fakeDiskExports(real: typeof import("node:fs")): unknown {
  for (const folder of HOME_FOLDERS)
    volume.mkdirSync(folder, { recursive: true });

  for (const spec of PACKAGED) {
    let path: string;
    try {
      path = asset.resolve(spec);
    } catch {
      continue;
    }
    volume.mkdirSync(parentOf(path), { recursive: true });
    volume.writeFileSync(path, real.readFileSync(path));
  }

  // The project's own manifest and runtime marker: bytes the app reads off the
  // folder it stands on, seeded at the path the app resolves as the packaged
  // wasm is seeded.
  for (const name of ["package.json", "bunfig.toml"]) {
    const path = new URL(`../${name}`, import.meta.url);
    try {
      const at = fileURLToPath(path);
      volume.mkdirSync(parentOf(at), { recursive: true });
      volume.writeFileSync(at, real.readFileSync(at));
    } catch {
      continue;
    }
  }

  return volume;
}

/** The promise view of the same volume. */
export function fakeDiskPromises(): unknown {
  return (volume as unknown as { promises: unknown }).promises;
}
