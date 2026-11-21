import { resolve } from "node:path";

/**
 * The project files a lens row needs, held off the paint.
 *
 * A read that was cut answers with a notice and no lines, so the lines a row
 * paints for it can only come off the disk. They used to be pulled inside the
 * paint: one synchronous open-and-read of the whole file for every row that
 * mounted, on the thread that draws the window, and again every time the log
 * scrolled that row back into its window.
 *
 * The read now goes out through the event loop and lands here. A paint only ever
 * reads this cache, so it never waits on the disk: a row shows nothing until the
 * file arrives, then repaints the moment it does. A file is read once however
 * many times its row mounts, and a held answer is handed back whatever its age,
 * so a row standing in the log never loses the lines it already showed.
 */

export type ProjectFileReader = (
  path: string,
) => string | null | Promise<string | null>;

const HELD_ENTRIES = 64;

const HELD_BYTES = 6 * 1024 * 1024;

/** How long a held file still answers a fresh mount without being asked again. */
const HELD_FOR_MS = 15_000;

interface Held {
  text: string | null;

  /** When the read landed, so a fresh mount can tell a held file from a stale one. */
  at: number;
}

const held = new Map<string, Held>();
const inFlight = new Map<string, Promise<void>>();
const watching = new Map<string, Set<(text: string | null) => void>>();

let heldBytes = 0;

/** The path a project file is held under: absolute, however the row spelled it. */
export const projectFileOf = (path: string): string => {
  const named = path.trim();
  return named === "" ? "" : resolve(named);
};

/** The text held for a path, or null when nothing is held for it (yet). */
export function heldProjectText(path: string): string | null {
  const entry = held.get(projectFileOf(path));
  return entry === undefined ? null : entry.text;
}

/** False while a held file is fresh enough for a fresh mount to skip the read. */
export function projectTextFresh(path: string): boolean {
  const entry = held.get(projectFileOf(path));
  return entry !== undefined && Date.now() - entry.at <= HELD_FOR_MS;
}

function bytesOf(text: string | null): number {
  return text === null ? 0 : text.length;
}

function drop(file: string): void {
  const entry = held.get(file);
  if (entry === undefined) return;
  heldBytes -= bytesOf(entry.text);
  held.delete(file);
}

function trimHeld(): void {
  for (const file of held.keys()) {
    if (held.size <= HELD_ENTRIES && heldBytes <= HELD_BYTES) return;
    drop(file);
  }
}

function tell(file: string, text: string | null): void {
  const listeners = watching.get(file);
  if (listeners === undefined) return;
  for (const listener of [...listeners]) listener(text);
}

function hold(file: string, text: string | null): void {
  drop(file);
  held.set(file, { text, at: Date.now() });
  heldBytes += bytesOf(text);
  trimHeld();
  tell(file, text);
}

/**
 * Ask for a file. Nothing here waits: the read is started, its answer lands in
 * the cache, and whoever watches that path is told.
 *
 * A file already held, or already on its way, is not asked for again: a log of
 * rows over one file, and a row repainting a hundred times, stand for one read.
 */
export function askProjectText(
  reader: ProjectFileReader,
  path: string,
): Promise<void> {
  const file = projectFileOf(path);
  if (file === "" || projectTextFresh(file)) return Promise.resolve();

  const standing = inFlight.get(file);
  if (standing !== undefined) return standing;

  // The read stands a turn off the loop, so a reader that answers at once still
  // cannot be reached from inside a paint.
  const flight = Promise.resolve()
    .then(() => reader(file))
    .then((text) => {
      hold(file, typeof text === "string" ? text : null);
    })
    .catch(() => {
      hold(file, null);
    })
    .finally(() => {
      inFlight.delete(file);
    });

  inFlight.set(file, flight);
  return flight;
}

/** Watch one path: told whenever a read lands for it. */
export function onProjectText(
  path: string,
  listener: (text: string | null) => void,
): () => void {
  const file = projectFileOf(path);
  const listeners = watching.get(file) ?? new Set<(text: string | null) => void>();
  watching.set(file, listeners);
  listeners.add(listener);

  return (): void => {
    const still = watching.get(file);
    if (still === undefined) return;
    still.delete(listener);
    if (still.size === 0) watching.delete(file);
  };
}

/**
 * Drop what is held for a path, so the next ask reads the file again.
 *
 * A row already standing keeps the lines it showed: this only stops the next row
 * from being served the old text.
 */
export function forgetProjectText(path: string): void {
  drop(projectFileOf(path));
}

/** What the cache holds, for a check that a file was not read twice. */
export function projectTextFigures(): { entries: number; bytes: number } {
  return { entries: held.size, bytes: heldBytes };
}
