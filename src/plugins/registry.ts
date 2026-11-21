// The app's plugin set: what every plugin is, how to fetch the code that answers
// to that name, and what the fetch booted into. The identity stands beside the
// name so the plugins panel can list a plugin — and switch it off — without
// importing a line of its code: a module is fetched only when its plugin is
// armed, so a switched-off plugin is never read and never run. A plugin folder
// found beside mu's settings or inside the project joins the same list, and one
// the app could not take is named by the panel with the reason it was refused.
import { CORE_IDENTITY } from "./core/identity";
import { LENSES_IDENTITY } from "./lenses/identity";
import { TOOLSETS_IDENTITY } from "./toolsets/identity";
import { SKILLS_IDENTITY } from "./skills/identity";
import { INTERACTION_IDENTITY } from "./interaction/identity";
import { WEB_SEARCH_IDENTITY } from "./web-search/identity";
import { WEB_FETCH_IDENTITY } from "./web-fetch/identity";
import { PACKAGE_REGISTRY_IDENTITY } from "./package-registry/identity";
import { HUGGINGFACE_IDENTITY } from "./huggingface/identity";
import { GITHUB_IDENTITY } from "./github/identity";
import { GUARDRAILS_IDENTITY } from "./guardrails/identity";
import { VCS_IDENTITY } from "./vcs/identity";
import { BROWSER_IDENTITY } from "./browser/identity";
import { CODE_QUALITY_IDENTITY } from "./code-quality/identity";
import { SYMBOLS_IDENTITY } from "./symbols/identity";
import { REFACTOR_IDENTITY } from "./refactor/identity";
import { DUCKDB_IDENTITY } from "./duckdb/identity";
import { MARKDOWN_IDENTITY } from "./markdown/identity";
import { FIGURES_IDENTITY } from "./figures/identity";
import { PROJECTS_IDENTITY } from "./projects/identity";
import { PROMPTS_IDENTITY } from "./prompts/identity";
import { TYPESCRIPT_IDENTITY } from "./typescript/identity";
import { MEMORY_IDENTITY } from "./memory/identity";
import { SNAPCOMPACT_IDENTITY } from "./snapcompact/identity";
import { SHELL_IDENTITY } from "./shell/identity";
import { TODO_IDENTITY } from "./todo/identity";
import type {
  PluginBrief,
  PluginRegistration,
} from "./core/lib/plugin/manifest";
import { createPluginHost } from "./core/lib/plugin/host";
import type { PluginHost } from "./core/lib/plugin/host";
import { pluginArming } from "./core/lib/plugin/store";
import {
  discoverPlugins,
  loadDiscoveredPlugin,
  projectPluginDir,
  userPluginDir,
  type DiscoveredPlugin,
  type RefusedPlugin,
} from "./discover";

// Where the app got a plugin from: written into this build, found in the
// person's settings folder, or found in the folder the project carries.
export type PluginOrigin = "built-in" | "config" | "project";

export interface PluginRosterEntry extends PluginBrief {
  origin: PluginOrigin;

  // The plugin's folder; "" for one written into this build.
  where: string;

  load(): Promise<PluginRegistration>;
}

export interface PluginRoster {
  entries: PluginRosterEntry[];

  // Plugin folders the app found and could not take, each with the reason.
  refused: RefusedPlugin[];
}

// A module answering to another name than the roster asked for is a mistake in
// this table, and saying which side drifted is the whole fix.
function claim(
  asked: string,
  registration: PluginRegistration,
): PluginRegistration {
  if (registration.name !== asked)
    throw new Error(
      `the roster loads ${JSON.stringify(asked)}, whose module calls itself ${JSON.stringify(registration.name)}`,
    );
  return registration;
}

const BUILT_IN: readonly PluginRosterEntry[] = [
  {
    name: "core",

    identity: CORE_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./core/plugin").then((module) =>
        claim("core", module.corePlugin),
      ),
  },
  {
    name: "lenses",

    identity: LENSES_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./lenses/plugin").then((module) =>
        claim("lenses", module.lensesPlugin),
      ),
  },
  {
    name: "toolsets",

    identity: TOOLSETS_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./toolsets/plugin").then((module) =>
        claim("toolsets", module.toolsetsPlugin),
      ),
  },
  {
    name: "skills",

    identity: SKILLS_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./skills/plugin").then((module) =>
        claim("skills", module.skillsPlugin),
      ),
  },
  {
    name: "interaction",

    identity: INTERACTION_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./interaction/plugin").then((module) =>
        claim("interaction", module.interactionPlugin),
      ),
  },
  {
    name: "web-search",

    identity: WEB_SEARCH_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./web-search/plugin").then((module) =>
        claim("web-search", module.webSearchPlugin),
      ),
  },
  {
    name: "web-fetch",

    identity: WEB_FETCH_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./web-fetch/plugin").then((module) =>
        claim("web-fetch", module.webFetchPlugin),
      ),
  },
  {
    name: "package-registry",

    identity: PACKAGE_REGISTRY_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./package-registry/plugin").then((module) =>
        claim("package-registry", module.packageRegistryPlugin),
      ),
  },
  {
    name: "huggingface",

    identity: HUGGINGFACE_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./huggingface/plugin").then((module) =>
        claim("huggingface", module.huggingFacePlugin),
      ),
  },
  {
    name: "github",

    identity: GITHUB_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./github/plugin").then((module) =>
        claim("github", module.githubPlugin),
      ),
  },
  {
    name: "guardrails",

    identity: GUARDRAILS_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./guardrails/plugin").then((module) =>
        claim("guardrails", module.guardrailsPlugin),
      ),
  },
  {
    name: "vcs",

    identity: VCS_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./vcs/plugin").then((module) => claim("vcs", module.vcsPlugin)),
  },
  {
    name: "browser",

    identity: BROWSER_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./browser/plugin").then((module) =>
        claim("browser", module.browserPlugin),
      ),
  },
  {
    name: "code-quality",

    identity: CODE_QUALITY_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./code-quality/plugin").then((module) =>
        claim("code-quality", module.codeQualityPlugin),
      ),
  },
  {
    name: "symbols",

    identity: SYMBOLS_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./symbols/plugin").then((module) =>
        claim("symbols", module.symbolsPlugin),
      ),
  },
  {
    name: "refactor",

    identity: REFACTOR_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./refactor/plugin").then((module) =>
        claim("refactor", module.refactorPlugin),
      ),
  },
  {
    name: "duckdb",

    identity: DUCKDB_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./duckdb/plugin").then((module) =>
        claim("duckdb", module.duckdbPlugin),
      ),
  },
  {
    name: "markdown",

    identity: MARKDOWN_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./markdown/plugin").then((module) =>
        claim("markdown", module.markdownPlugin),
      ),
  },
  {
    name: "figures",

    identity: FIGURES_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./figures/plugin").then((module) =>
        claim("figures", module.figuresPlugin),
      ),
  },
  {
    name: "projects",

    identity: PROJECTS_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./projects/plugin").then((module) =>
        claim("projects", module.projectsPlugin),
      ),
  },
  {
    name: "prompts",

    identity: PROMPTS_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./prompts/plugin").then((module) =>
        claim("prompts", module.promptsPlugin),
      ),
  },
  {
    name: "typescript",

    identity: TYPESCRIPT_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./typescript/plugin").then((module) =>
        claim("typescript", module.typescriptPlugin),
      ),
  },
  {
    name: "memory",

    identity: MEMORY_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./memory/plugin").then((module) =>
        claim("memory", module.memoryPlugin),
      ),
  },
  {
    name: "snapcompact",

    identity: SNAPCOMPACT_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./snapcompact/plugin").then((module) =>
        claim("snapcompact", module.snapcompactPlugin),
      ),
  },
  {
    name: "shell",

    identity: SHELL_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./shell/plugin").then((module) =>
        claim("shell", module.shellPlugin),
      ),
  },
  {
    name: "todo",

    identity: TODO_IDENTITY,

    origin: "built-in",

    where: "",

    load: () =>
      import("./todo/plugin").then((module) =>
        claim("todo", module.todoPlugin),
      ),
  },
];

const discovered = (plugin: DiscoveredPlugin): PluginRosterEntry => ({
  name: plugin.name,

  identity: plugin.identity,

  origin: plugin.source,

  where: plugin.origin,

  load: () => loadDiscoveredPlugin(plugin),
});

export function pluginRoster(
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): PluginRoster {
  const found: DiscoveredPlugin[] = [];
  const refused: RefusedPlugin[] = [];

  // The project's folder is read last, so a repository's own copy of a plugin
  // stands in front of the person's copy and of the one written into this build.
  for (const [index, dir] of [
    userPluginDir(env),
    projectPluginDir(cwd),
  ].entries()) {
    const seen = discoverPlugins(dir, index === 0 ? "config" : "project");
    found.push(...seen.found);
    refused.push(...seen.refused);
  }

  const byName = new Map<string, PluginRosterEntry>();
  for (const entry of BUILT_IN) byName.set(entry.name, entry);
  for (const plugin of found) byName.set(plugin.name, discovered(plugin));

  return { entries: [...byName.values()], refused };
}

export interface LoadedRoster {
  // Every plugin the app knows about, armed or not, in the order the panels stand.
  entries: PluginRosterEntry[];

  // The armed ones, fetched, in the same order.
  registrations: PluginRegistration[];

  switchedOff: string[];

  refused: RefusedPlugin[];
}

// The plugins that stand, fetched. A plugin that is switched off is never
// fetched and never evaluated: its tools are not built and the code it pulls in
// is not run, so a plugin costs nothing once it is off.
export async function fetchPlugins(
  entries: readonly PluginRosterEntry[],
  isOn: (name: string) => boolean,
): Promise<{
  registrations: PluginRegistration[];

  switchedOff: string[];

  refused: RefusedPlugin[];
}> {
  const armed: PluginRosterEntry[] = [];
  const switchedOff: string[] = [];
  for (const entry of entries) {
    if (isOn(entry.name)) armed.push(entry);
    else switchedOff.push(entry.name);
  }

  const fetched = await Promise.all(
    armed.map(async (entry): Promise<Fetch> => {
      try {
        return { entry, registration: await entry.load(), reason: "" };
      } catch (error) {
        return {
          entry,

          reason: error instanceof Error ? error.message : String(error),
        };
      }
    }),
  );

  const registrations: PluginRegistration[] = [];
  const refused: RefusedPlugin[] = [];

  for (const one of fetched) {
    if (one.registration !== undefined) {
      registrations.push(one.registration);
      continue;
    }

    // A plugin written into this build that will not load is a fault in the
    // build, and the boot stops on it. A plugin folder the person put there is
    // theirs: the window starts without it, and the panel says why.
    if (one.entry.origin === "built-in")
      throw new Error(
        `plugin ${one.entry.name} is part of this build and will not load: ${one.reason}`,
      );

    refused.push({ where: one.entry.where, reason: one.reason });
  }

  return { registrations, switchedOff, refused };
}

// The roster of both plugin folders and of this build, gated by what the person
// armed, and fetched.
export async function loadPlugins(
  isOn: (name: string) => boolean,
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<LoadedRoster> {
  const roster = pluginRoster(cwd, env);
  const taken = await fetchPlugins(roster.entries, isOn);

  return {
    entries: roster.entries,

    registrations: taken.registrations,

    switchedOff: taken.switchedOff,

    refused: [...roster.refused, ...taken.refused],
  };
}

interface Fetch {
  entry: PluginRosterEntry;

  registration?: PluginRegistration;

  reason: string;
}

// What this run booted with.
//
// The plugins are fetched once, here, gated by what the person armed. The host
// they register into is not built here: it is built on the first read of it.
// Building it runs every plugin's setup, and that cannot happen while this
// module is still being read. The fetch below is awaited inside the module body,
// so a plugin module — or a core module behind it — can be reached by another
// plugin's setup before its own body has run, and a value read then stops the
// boot with "cannot access before initialization". Nothing asks what the plugins
// registered before they have registered, so the first read is late enough.
const taken = await loadPlugins((name) => pluginArming.isOn(name));

let hostRef: PluginHost | null = null;

// The host the plugins registered into, built once, on the first read.
export function host(): PluginHost {
  hostRef ??= createPluginHost(taken.registrations, {
    disarmed: taken.switchedOff,
  });
  return hostRef;
}

// Every plugin this build stands, armed or not, in the order the panels stand.
export function plugins(): readonly PluginRosterEntry[] {
  return taken.entries;
}

// Plugin folders the app could not take, each with the reason it was refused.
export function refusedFolders(): readonly RefusedPlugin[] {
  return taken.refused;
}
