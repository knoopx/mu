// Plugins that are not part of this build. The app looks in two folders and
// takes every subfolder holding a plugin.json: the person's own plugin folder
// beside mu's settings, and the project's, which is the one a repository carries
// for itself. A folder found in both stands once, as the project's copy.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  identityRefusal,
  PLUGIN_CATEGORIES,
  type PluginCategory,
  type PluginIdentity,
  type PluginRegistration,
  type PluginSetup,
} from "./core/lib/plugin/manifest";
import { muConfigDir, muPathUnder } from "./core/lib/utils/paths";

const PLUGIN_FOLDER = "plugins";

const MANIFEST = "plugin.json";

// The module a folder runs, tried in this order when the manifest names none.
const MAINS = ["plugin.ts", "plugin.tsx", "index.ts", "index.js"];

const NAME = /^[a-z0-9][a-z0-9._-]*$/;

export const projectPluginDir = (cwd: string): string =>
  join(cwd, ".mu", PLUGIN_FOLDER);

export const userPluginDir = (env: NodeJS.ProcessEnv = process.env): string =>
  muPathUnder(muConfigDir(env), PLUGIN_FOLDER);

// Which of the two folders a plugin was found in.
export type PluginSource = "config" | "project";

export interface DiscoveredPlugin {
  name: string;

  identity: PluginIdentity;

  // The module this folder runs, as an absolute path.
  entry: string;

  // The folder it was found in.
  origin: string;

  source: PluginSource;
}

export interface RefusedPlugin {
  where: string;

  reason: string;
}

export interface Discovery {
  found: DiscoveredPlugin[];

  refused: RefusedPlugin[];
}

const NOTHING: Discovery = { found: [], refused: [] };

const text = (given: unknown): string =>
  typeof given === "string" ? given.trim() : "";

const field = (raw: unknown, key: string): string =>
  text(
    raw === null || typeof raw !== "object"
      ? undefined
      : (raw as Record<string, unknown>)[key],
  );

function readManifest(
  folder: string,
): { raw: unknown; manifest: Record<string, unknown> } | RefusedPlugin {
  const path = join(folder, MANIFEST);
  let printed: string;
  try {
    printed = readFileSync(path, "utf8");
  } catch {
    return {
      where: folder,
      reason: `no ${MANIFEST} — a plugin folder states what it is`,
    };
  }
  try {
    const raw = JSON.parse(printed) as unknown;
    if (raw === null || typeof raw !== "object" || Array.isArray(raw))
      return { where: folder, reason: `${MANIFEST} is not an object` };
    return { raw, manifest: raw as Record<string, unknown> };
  } catch (error) {
    return {
      where: folder,
      reason: `${MANIFEST} is not readable: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function entryOf(
  folder: string,
  given: string,
): { entry?: string; reason?: string } {
  const named = text(given);
  const candidates = named === "" ? MAINS : [named];
  for (const candidate of candidates) {
    const path = join(folder, candidate);
    if (existsSync(path) && statSync(path).isFile()) return { entry: path };
  }
  return {
    reason:
      named === ""
        ? `none of ${MAINS.join(", ")} stands in the folder — ${MANIFEST} can name the module with "main"`
        : `${JSON.stringify(named)} named by ${MANIFEST} is not a file in the folder`,
  };
}

export function discoverPlugins(dir: string, source: PluginSource): Discovery {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return NOTHING;

  const found: DiscoveredPlugin[] = [];
  const refused: RefusedPlugin[] = [];

  for (const leaf of readdirSync(dir).sort()) {
    const folder = join(dir, leaf);
    if (!statSync(folder).isDirectory()) continue;

    const manifest = readManifest(folder);
    if ("reason" in manifest) {
      refused.push(manifest);
      continue;
    }

    const name = text(manifest.manifest["name"]);
    if (name === "") {
      refused.push({ where: folder, reason: `${MANIFEST} names no plugin` });
      continue;
    }
    if (!NAME.test(name)) {
      refused.push({
        where: folder,
        reason: `${JSON.stringify(name)} is not a plugin name — lower-case letters, digits, dots, underscores and dashes`,
      });
      continue;
    }
    if (name !== leaf) {
      refused.push({
        where: folder,
        reason: `${MANIFEST} calls the plugin ${JSON.stringify(name)} while the folder is ${JSON.stringify(leaf)} — the folder is the name`,
      });
      continue;
    }

    const identity: PluginIdentity = {
      title: field(manifest.raw, "title"),
      summary: field(manifest.raw, "summary"),
      icon: field(manifest.raw, "icon") as PluginIdentity["icon"],
      category: field(manifest.raw, "category") as PluginCategory,
    };
    const refusal = identityRefusal(name, identity);
    if (refusal !== "") {
      refused.push({ where: folder, reason: refusal });
      continue;
    }

    const entry = entryOf(folder, field(manifest.raw, "main"));
    if (entry.reason !== undefined) {
      refused.push({ where: folder, reason: entry.reason });
      continue;
    }

    found.push({
      name,
      identity,
      entry: entry.entry ?? "",
      origin: folder,
      source,
    });
  }

  return { found, refused };
}

// The door a folder's module comes in through. The app imports the file off
// the real disk; a test that stands plugin folders on the volume hands its own
// loader in, because the volume is no sight the module loader has.
export type PluginModuleLoader = (entry: string) => Promise<{
  default?: unknown;
}>;

const importedModule: PluginModuleLoader = async (entry) =>
  (await import(pathToFileURL(entry).href)) as { default?: unknown };

// The folder's module answers with { name, setup }. It is handed the same API a
// plugin written inside this tree is handed, and it imports nothing from here:
// the api is the whole door.
export async function loadDiscoveredPlugin(
  plugin: DiscoveredPlugin,
  loadModule: PluginModuleLoader = importedModule,
): Promise<PluginRegistration> {
  const at = `plugin ${plugin.name} in ${plugin.origin}`;

  const module = await loadModule(plugin.entry);
  const given = module.default as { name?: unknown; setup?: unknown } | null;

  if (given === null || typeof given !== "object")
    throw new Error(
      `${at} exports nothing — the module's default export is { name, setup }`,
    );
  if (typeof given.setup !== "function")
    throw new Error(
      `${at} has no setup to run — the module's default export is { name, setup }`,
    );
  if (text(given.name) !== plugin.name)
    throw new Error(
      `${at} answers to ${JSON.stringify(text(given.name))} — its plugin.json names it ${JSON.stringify(plugin.name)}`,
    );

  return {
    name: plugin.name,
    identity: plugin.identity,
    setup: given.setup as PluginSetup,
  };
}
