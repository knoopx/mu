import { lstatSync } from "node:fs";
import { resolve, sep } from "node:path";

export type ProjectFileRead =
  | { ok: true; name: string; target: string }
  | { ok: false; error: string };

export function projectFile(cwd: string, path: string): ProjectFileRead {
  const name = path.trim();
  if (name === "") return { ok: false, error: "No file under the cursor" };

  const root = resolve(cwd);
  const target = resolve(root, name);
  if (target === root || !target.startsWith(root + sep))
    return { ok: false, error: `${name} is not inside this folder` };

  let stats: ReturnType<typeof lstatSync>;
  try {
    stats = lstatSync(target);
  } catch {
    return { ok: false, error: `${name} is already gone` };
  }
  if (stats.isDirectory()) return { ok: false, error: `${name} is a folder` };

  return { ok: true, name, target };
}
