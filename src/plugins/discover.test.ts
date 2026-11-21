import { fakeDisk } from "../../test/disk";
import { describe, expect, test } from "vitest";
import {
  cpSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  discoverPlugins,
  loadDiscoveredPlugin,
  projectPluginDir,
  userPluginDir,
  type DiscoveredPlugin,
} from "./discover";
import { fetchPlugins, pluginRoster } from "./registry";
import { createPluginHost } from "./core/lib/plugin/host";

const scratch = (): string => fakeDisk.folder("mu-plugin-folders");

// A pair of plugin folders: the person's beside mu's settings, and the
// project's, each addressed the way the app addresses them.
const twoFolders = (): {
  config: string;
  project: string;
  projectRoot: string;
  env: NodeJS.ProcessEnv;
} => {
  const root = scratch();
  const config = join(root, "config");
  const project = join(root, "project");
  mkdirSync(join(config, "mu", "plugins"), { recursive: true });
  mkdirSync(join(project, ".mu", "plugins"), { recursive: true });
  return {
    config: userPluginDir({ ...process.env, XDG_CONFIG_HOME: config }),
    project: projectPluginDir(project),
    projectRoot: project,
    env: { ...process.env, XDG_CONFIG_HOME: config },
  };
};

const takeFolder = (
  root: string,
  name: string,
  manifest: Record<string, unknown> = {},
  moduleText = "export default { name: %s, setup() {} };".replace(
    "%s",
    JSON.stringify(name),
  ),
): string => {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "plugin.json"),
    `${JSON.stringify(
      {
        name,
        title: "Word count",
        summary: "Counts the words of a file.",
        icon: "text",
        category: "project",
        ...manifest,
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(join(dir, "plugin.ts"), moduleText);
  return dir;
};

const ONLY_IN_ROSTER = new Set(
  pluginRoster(scratch(), {}).entries.map((entry) => entry.name),
);

describe("the folders mu reads for plugins", () => {
  test("one is the person's, beside mu's settings, and one the project's", () => {
    const folders = twoFolders();
    expect(folders.config).toContain(join("config", "mu", "plugins"));
    expect(folders.project).toContain(join(".mu", "plugins"));
  });

  test("a plugin folder joins the roster, and says which folder it came from", () => {
    const folders = twoFolders();
    takeFolder(folders.config, "wordcount");

    const roster = pluginRoster(folders.projectRoot, folders.env);
    const entry = roster.entries.find((one) => one.name === "wordcount");

    expect(entry?.origin).toBe("config");
    expect(entry?.identity.title).toBe("Word count");
    expect(entry?.where).toBe(join(folders.config, "wordcount"));
  });

  test("the project's copy answers for a name the settings folder also has", () => {
    const folders = twoFolders();
    takeFolder(folders.config, "wordcount", {
      summary: "The person's copy of the counter.",
    });
    takeFolder(folders.project, "wordcount", {
      summary: "This repository's copy of the counter.",
    });

    const entry = pluginRoster(folders.projectRoot, folders.env).entries.find(
      (one) => one.name === "wordcount",
    );

    expect(entry?.origin).toBe("project");
    expect(entry?.identity.summary).toBe(
      "This repository's copy of the counter.",
    );
  });

  test("a plugin folder never replaces the roster's order", () => {
    const folders = twoFolders();
    takeFolder(folders.project, "wordcount");

    const names = pluginRoster(folders.projectRoot, folders.env).entries.map(
      (entry) => entry.name,
    );
    const builtIn = names.filter((name) => ONLY_IN_ROSTER.has(name));

    expect(names[names.length - 1]).toBe("wordcount");
    expect(builtIn[0]).toBe("core");
  });
});

describe("what a plugin folder has to state", () => {
  const refusedUnder = (
    manifest: Record<string, unknown>,
    moduleText?: string,
  ): { where: string; reason: string } => {
    const folders = twoFolders();
    const folder = takeFolder(
      folders.config,
      "wordcount",
      manifest,
      moduleText,
    );
    const { refused } = discoverPlugins(folders.config, "config");
    const refusal = refused.find((one) => one.where === folder);
    if (refusal === undefined) throw new Error(`nothing refused for ${folder}`);
    return refusal;
  };

  test("a folder without a plugin.json is refused, and said so", () => {
    const folders = twoFolders();
    mkdirSync(join(folders.config, "stray"), { recursive: true });

    expect(
      discoverPlugins(folders.config, "config").refused[0]?.reason,
    ).toContain("plugin.json");
  });

  test("a folder whose manifest names nothing is refused", () => {
    expect(refusedUnder({ name: "" }).reason).toContain("names no plugin");
  });

  test("a folder is named by its folder, not by what it wrote", () => {
    expect(refusedUnder({ name: "spelling" }).reason).toContain(
      "the folder is the name",
    );
  });

  test("a plugin name that is not a slug is refused", () => {
    expect(refusedUnder({ name: "Word Count" }).reason).toContain(
      "is not a plugin name",
    );
  });

  test("the identity answers to the rules a built-in plugin answers to", () => {
    expect(refusedUnder({ summary: "" }).reason).toContain("no summary");
    expect(
      refusedUnder({
        title: "Wordcount",
        summary: "wordcount — counts the words of a file.",
      }).reason,
    ).toContain("restating its own name");
    expect(refusedUnder({ category: "counters" }).reason).toContain(
      "claims the category",
    );
  });

  test("a module the folder does not hold is refused", () => {
    expect(refusedUnder({ main: "absent.ts" }).reason).toContain("absent.ts");
  });

  test("a manifest with no module standing in the folder is refused", () => {
    const folders = twoFolders();
    const dir = join(folders.config, "hollow");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "plugin.json"),
      JSON.stringify({
        name: "hollow",
        title: "Hollow",
        summary: "A plugin folder with nothing to run.",
        icon: "text",
        category: "project",
      }),
    );

    expect(
      discoverPlugins(folders.config, "config").refused[0]?.reason,
    ).toContain("none of plugin.ts, plugin.tsx, index.ts, index.js");
  });

  test("a module answering to another name is refused when it is loaded", async () => {
    const folders = twoFolders();
    takeFolder(
      folders.config,
      "wordcount",
      {},
      "export default { name: 'other', setup() {} };",
    );

    const plugin = discoverPlugins(folders.config, "config").found[0];

    await expect(
      loadDiscoveredPlugin(plugin as DiscoveredPlugin),
    ).rejects.toThrow(/answers to "other"/);
  });

  test("a module with no setup is refused", async () => {
    const folders = twoFolders();
    takeFolder(folders.config, "wordcount", {}, "export default {};");

    const plugin = discoverPlugins(folders.config, "config").found[0];

    await expect(
      loadDiscoveredPlugin(plugin as DiscoveredPlugin),
    ).rejects.toThrow(/no setup to run/);
  });
});

describe("fetching only what stands", () => {
  test("a switched-off plugin's module never enters the process", async () => {
    const folders = twoFolders();
    const marker = join(scratch(), "loaded.marker");
    const entry = takeFolder(
      folders.config,
      "wordcount",
      {},
      `import { writeFileSync } from "node:fs";
writeFileSync(${JSON.stringify(marker)}, "the module was fetched");
export default { name: "wordcount", setup() {} };`,
    );
    expect(entry).toContain("wordcount");

    const off = await fetchPlugins(
      pluginRoster(folders.projectRoot, folders.env).entries.filter(
        (one) => one.origin !== "built-in",
      ),
      () => false,
    );

    expect(off.registrations).toHaveLength(0);
    expect(off.switchedOff).toEqual(["wordcount"]);
    expect(existsSync(marker)).toBe(false);

    const on = await fetchPlugins(
      pluginRoster(folders.projectRoot, folders.env).entries.filter(
        (one) => one.origin !== "built-in",
      ),
      () => true,
    );

    expect(on.registrations.map((plugin) => plugin.name)).toEqual([
      "wordcount",
    ]);
    expect(existsSync(marker)).toBe(true);
  });

  test("a plugin folder that will not load is refused, and the rest stand", async () => {
    const folders = twoFolders();
    const broken = takeFolder(
      folders.config,
      "broken",
      {},
      "throw new Error('the module could not read its grammar');",
    );
    takeFolder(folders.config, "wordcount");

    const taken = await fetchPlugins(
      pluginRoster(folders.projectRoot, folders.env).entries.filter(
        (one) => one.origin !== "built-in",
      ),
      () => true,
    );

    expect(taken.registrations.map((plugin) => plugin.name)).toEqual([
      "wordcount",
    ]);
    expect(taken.refused[0]?.where).toBe(broken);
    expect(taken.refused[0]?.reason).toContain("could not read its grammar");
  });
});

describe("the plugin folder this build documents", () => {
  test("is a plugin the host takes, with its tool and its row", async () => {
    const folders = twoFolders();
    cpSync(
      join(import.meta.dirname, "..", "..", "docs", "plugin-folders", "wordcount"),
      join(folders.project, "wordcount"),
      { recursive: true },
    );

    const taken = await fetchPlugins(
      pluginRoster(folders.projectRoot, folders.env).entries.filter(
        (one) => one.origin !== "built-in",
      ),
      () => true,
    );

    expect(taken.refused).toEqual([]);

    const host = createPluginHost(taken.registrations);

    expect(host.slots.commands.map((tool) => tool.name)).toEqual(["word-count"]);
    expect(host.slots.rows.map((row) => row.key)).toEqual(["wordcount"]);
    expect(host.contributionsFor("wordcount").commands).toEqual(["word-count"]);
  });
});
