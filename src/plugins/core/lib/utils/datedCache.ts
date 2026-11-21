import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { muCacheDir } from "./paths";

export interface CacheEntry<T> {
  at: number;
  value: T;
}

const fileFor = (namespace: string, scope: string): string =>
  join(
    muCacheDir(),
    namespace,
    `${createHash("sha256").update(scope).digest("hex")}.json`,
  );

export async function readCache<T>(
  namespace: string,
  scope: string,
  ttlMs: number,
): Promise<CacheEntry<T> | null> {
  try {
    const raw = await readFile(fileFor(namespace, scope), "utf8");
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (typeof entry?.at !== "number" || entry.value === undefined) return null;
    if (Date.now() - entry.at > ttlMs) return null;
    return entry;
  } catch {
    return null;
  }
}

export async function writeCache<T>(
  namespace: string,
  scope: string,
  value: T,
): Promise<void> {
  try {
    await mkdir(join(muCacheDir(), namespace), { recursive: true });
    await writeFile(
      fileFor(namespace, scope),
      JSON.stringify({ at: Date.now(), value }),
      "utf8",
    );
  } catch {}
}
