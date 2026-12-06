import { describe, expect, test } from "vitest";

import type {
  BannerBlockSurface,
  CommandSurface,
  PanelSurface,
  Command,
} from "./manifest";
import type { LensSources, MemoryPage } from "./host";
import type { CallRule, Lens } from "../lenses/types";
import type { TestProvider } from "../testing/types";
import { checkSwitches } from "../checks/switches";
import type { CheckSources, Formatter, Linter } from "../checks/types";
import { createPluginHost, type PluginHost } from "./host";
import { definePlugin } from "./manifest";

const listPanel = (
  over: Partial<PanelSurface<unknown>> = {},
): PanelSurface<unknown> => ({
  target: "memories",
  keybinding: "composer.memories",
  open: { type: "openPick", target: "memories" },
  panel: () => ({ rows: [{ kind: "option", key: "a", label: "A" }] }),
  ...over,
});

const panelOf = (over: Partial<PanelSurface<unknown>> = {}) =>
  definePlugin(
    "a-list-panel",
    {
      title: "List",
      summary: "one list panel, for the key-hint test",
      icon: "dashboard",
      category: "surface",
    },
    (app) => {
      app.composer.panel(listPanel(over));
    },
  );

describe("the keys a panel prints and the keys it answers", () => {
  test("a panel that prints a delete word has to answer one", () => {
    expect(() => createPluginHost([panelOf({ deletes: "forget" })])).toThrow(
      /prints a delete chip it never answers/,
    );
  });

  test("a panel that answers a delete has to say the word for it", () => {
    expect(() =>
      createPluginHost([panelOf({ deleteRow: () => undefined })]),
    ).toThrow(/answers a delete it never prints a word for/);
  });

  test("a panel that says both is taken, and its rows are the panel's own", () => {
    const host = createPluginHost([
      panelOf({ deletes: "forget", deleteRow: () => undefined }),
    ]);
    expect(host.slots.panels.map((panel) => panel.target)).toEqual([
      "memories",
    ]);
  });
});

const A_COMPOSE: NonNullable<PanelSurface<unknown>["compose"]> = {
  placeholder: "the new line",
  submit: () => ({ wrote: true, notice: "the line went in" }),
};

const composePanelPlugin = (draws: boolean) =>
  definePlugin(
    "a-draft-panel",
    {
      title: "Draft",
      summary: "one panel that can stand a draft composer, for the guard test",
      icon: "dashboard",
      category: "surface",
    },
    (app) => {
      const surface: PanelSurface<unknown> = {
        target: "memories",
        keybinding: "composer.memories",
        open: { type: "openPick", target: "memories" },
        compose: A_COMPOSE,
      };
      if (draws)
        surface.panel = () => ({
          rows: [{ kind: "option", key: "a", label: "A" }],
        });
      app.composer.panel(surface);
    },
  );

describe("a panel that can stand a draft composer", () => {
  test("the panel that stands one has to say what it draws", () => {
    expect(() => createPluginHost([composePanelPlugin(false)])).toThrow(
      /stands a draft composer it draws nothing for/,
    );
  });

  test("a panel that draws it is taken, and keeps the surface", () => {
    const host = createPluginHost([composePanelPlugin(true)]);

    expect(host.slots.panels[0]?.compose?.placeholder).toBe("the new line");
  });
});

const stackPanel = (
  over: Partial<PanelSurface<unknown>> = {},
): PanelSurface<unknown> => ({
  target: "changes",
  keybinding: "composer.changes",
  open: { type: "openChanges" },
  panel: () => ({ rows: [{ kind: "option", key: "a", label: "A" }] }),
  paneServices: () => ({ pointAt: () => undefined }),
  ...over,
});

const revsetPane = (
  over: Partial<PanelSurface<unknown>> = {},
): PanelSurface<unknown> => ({
  target: "revset",
  from: "changes",
  open: { type: "descend", target: "revset" },
  choose: "point at",
  panel: () => ({ rows: [{ kind: "option", key: "heads", label: "Heads" }] }),
  pick: () => undefined,
  ...over,
});

const descentPlugin = (
  parent: PanelSurface<unknown> | null,
  pane: PanelSurface<unknown>,
) =>
  definePlugin(
    "a-descent",
    {
      title: "Stack",
      summary: "a panel and a pane descended out of it, for the descent test",
      icon: "dashboard",
      category: "surface",
    },
    (app) => {
      if (parent !== null) app.composer.panel(parent);
      app.composer.panel(pane);
    },
  );

const stackPlugin = (name: string) =>
  definePlugin(
    name,
    {
      title: "Stack",
      summary: "the panel a pane descends out of, for the arming test",
      icon: "dashboard",
      category: "surface",
    },
    (app) => {
      app.composer.panel(stackPanel());
    },
  );

describe("a pane that descends out of a panel", () => {
  test("a pane naming a list no plugin took is refused", () => {
    expect(() => createPluginHost([descentPlugin(null, revsetPane())])).toThrow(
      /descends out of "changes", which no plugin took/,
    );
  });

  test("a pane whose panel offers panes nothing is refused", () => {
    expect(() =>
      createPluginHost([
        descentPlugin(stackPanel({ paneServices: undefined }), revsetPane()),
      ]),
    ).toThrow(/which names no services for a pane of it/);
  });

  test("a pane that takes a chord of its own is refused", () => {
    expect(() =>
      createPluginHost([
        descentPlugin(
          stackPanel(),
          revsetPane({ keybinding: "composer.revsets" }),
        ),
      ]),
    ).toThrow(/takes a chord of its own, so its Escape has no way back/);
  });

  test("a panel and the pane descended out of it are taken together", () => {
    const host = createPluginHost([descentPlugin(stackPanel(), revsetPane())]);
    expect(host.slots.panels.map((panel) => panel.target)).toEqual([
      "changes",
      "revset",
    ]);
  });

  test("a pane whose panel was switched off starts, and loses the descent", () => {
    const host = createPluginHost(
      [stackPlugin("the-stack"), descentPlugin(null, revsetPane())],
      { disarmed: ["the-stack"] },
    );

    expect(host.slots.panels.map((panel) => panel.target)).toEqual(["revset"]);
    expect(host.slots.panels[0]?.from).toBeUndefined();
  });
});

const commandPlugin = (name: string, ...commands: CommandSurface[]) =>
  definePlugin(
    name,
    {
      title: "Commands",
      summary: "one command, for the registration test",
      icon: "terminal",
      category: "surface",
    },
    (app) => {
      for (const command of commands) app.composer.command(command);
    },
  );

const cmd = (over: Partial<CommandSurface> = {}): CommandSurface => ({
  name: "board",
  description: "open the board",
  ...over,
});

describe("the commands a host will take", () => {
  test("a command is kept, named, and counted against its plugin", () => {
    const host = createPluginHost([commandPlugin("a-command", cmd())]);
    expect(host.slots.composerCommands.map((command) => command.name)).toEqual([
      "board",
    ]);
    expect(host.contributionsFor("a-command").composerCommands).toEqual([
      "board",
    ]);
  });

  test("a command may name the chord that does the same thing, and the palette prints it", () => {
    const host = createPluginHost([
      commandPlugin("a-command", cmd({ keybinding: "ui.newSession" })),
    ]);
    expect(host.slots.composerCommands[0].keybinding).toBe("ui.newSession");
  });

  test("a command's chord the keymap has never heard of is refused by name", () => {
    expect(() =>
      createPluginHost([
        commandPlugin("a-command", cmd({ keybinding: "composer.nope" })),
      ]),
    ).toThrow(/not in the app's keymap/);
  });

  test("a command may name a command line to spawn — a doing, not a surface", () => {
    const host = createPluginHost([
      commandPlugin("a-command", cmd({ run: "bun run dev" })),
    ]);
    expect(host.slots.composerCommands[0].run).toBe("bun run dev");
  });

  test("a command that says it spawns a line and names none is refused", () => {
    expect(() =>
      createPluginHost([commandPlugin("a-command", cmd({ run: "  " }))]),
    ).toThrow(/spawn a command line and named none/);
  });

  test("a command cannot open a surface and spawn a command line at once", () => {
    expect(() =>
      createPluginHost([
        commandPlugin("a-command", cmd({ run: "bun run dev", target: "tree" })),
      ]),
    ).toThrow(/a surface to open and a command line/);
  });

  test("a command may carry the words the agent is sent — a prompt file's body, not a run", () => {
    const host = createPluginHost([
      commandPlugin(
        "a-command",
        cmd({ instruction: "Review the working copy diff." }),
      ),
    ]);
    expect(host.slots.composerCommands[0].instruction).toBe(
      "Review the working copy diff.",
    );
  });

  test("a command that says it sends words and names none is refused", () => {
    expect(() =>
      createPluginHost([
        commandPlugin("a-command", cmd({ instruction: "  " })),
      ]),
    ).toThrow(/send the agent words and named none/);
  });

  test("a command cannot send words and run, raise or act at once", () => {
    expect(() =>
      createPluginHost([
        commandPlugin(
          "a-command",
          cmd({ instruction: "Review it.", run: "bun run dev" }),
        ),
      ]),
    ).toThrow(/words to send and something else to do/);
    expect(() =>
      createPluginHost([
        commandPlugin(
          "a-command",
          cmd({ instruction: "Review it.", act: () => undefined }),
        ),
      ]),
    ).toThrow(/words to send and something else to do/);
  });

  test("the composer says which names it already holds, so a plugin yields to them", () => {
    const held: string[] = [];
    const reader = definePlugin(
      "second",
      {
        title: "Reader",
        summary: "reads the names the palette already has",
        icon: "grid-view",
        category: "surface",
      },
      (app) => {
        held.push(...app.composer.names());
        app.composer.command(cmd({ name: "reader" }));
      },
    );
    const host = createPluginHost([
      commandPlugin("first", cmd()),
      reader,
      commandPlugin("third", cmd({ name: "third" })),
    ]);
    expect(held).toEqual(["board"]);
    expect(host.slots.composerCommands.map((command) => command.name)).toEqual([
      "board",
      "reader",
      "third",
    ]);
  });

  test("two plugins cannot contribute one command name", () => {
    expect(() =>
      createPluginHost([
        commandPlugin("first", cmd()),
        commandPlugin("second", cmd()),
      ]),
    ).toThrow(/already has it/);
  });
});

const bannerPlugin = (name: string, block: BannerBlockSurface) =>
  definePlugin(
    name,
    {
      title: "Feed",
      summary: "one banner block, for the registration test",
      icon: "grid-view",
      category: "surface",
    },
    (app) => {
      app.banner.register(block);
    },
  );

const feed = (over: Partial<BannerBlockSurface> = {}): BannerBlockSurface => ({
  id: "changes",
  content: () => null as never,
  ...over,
});

describe("the banner blocks a host will take", () => {
  test("a plugin's block is kept, named, and counted against it", () => {
    const host = createPluginHost([bannerPlugin("vcs", feed())]);
    expect(host.slots.banners.map((block) => block.id)).toEqual(["changes"]);
    expect(host.contributionsFor("vcs").banners).toEqual(["changes"]);
  });

  test("two plugins cannot declare one block name — the settings file names one", () => {
    expect(() =>
      createPluginHost([
        bannerPlugin("first", feed()),
        bannerPlugin("second", feed()),
      ]),
    ).toThrow(/already has it/);
  });

  test("a block with no name is refused: the settings file has to be able to call it", () => {
    expect(() =>
      createPluginHost([bannerPlugin("a", feed({ id: "" }))]),
    ).toThrow(/no name/);
  });

  test("a block that draws nothing is refused — an entry that buys air is not a feature", () => {
    expect(() =>
      createPluginHost([bannerPlugin("a", feed({ content: undefined }))]),
    ).toThrow(/draws nothing for it/);
  });

  test("a settings field that is not a schema is refused where it is written", () => {
    expect(() =>
      createPluginHost([
        bannerPlugin("a", feed({ settings: { limit: 8 } as never })),
      ]),
    ).toThrow(/not a schema/);
  });
});

const commandOf = (name: string, over: Partial<Command> = {}): Command =>
  ({
    name,
    icon: "terminal",
    label: name,
    description: "one command, for the registration test",
    parameters: {} as never,
    async execute(): Promise<never> {
      return undefined as never;
    },
    ...over,
  }) as unknown as Command;

const commandsPlugin = (plugin: string, ...commands: Command[]) =>
  definePlugin(
    plugin,
    {
      title: "Commands",
      summary: "one command, for the registration test",
      icon: "terminal",
      category: "agent",
    },
    (app) => {
      app.commands.register(...commands);
    },
  );

// The door to the model, declared by whoever owns the interpreter.
const interpreterPlugin = (plugin: string, name: string) =>
  definePlugin(
    plugin,
    {
      title: "Interpreter",
      summary: "one door to the model, for the registration test",
      icon: "terminal",
      category: "agent",
    },
    (app) => {
      app.agent.tool(commandOf(name));
    },
  );

describe("the commands a host registers", () => {
  test("the host answers which plugin registered a command", () => {
    let answer: ((commandName: string) => string) | undefined;
    const host = createPluginHost([
      definePlugin(
        "github",
        {
          title: "GitHub",
          summary: "answers who registered what",
          icon: "terminal",
          category: "agent",
        },
        (app) => {
          answer = app.commands.owner;
          app.commands.register(commandOf("github-file"));
        },
      ),
      commandsPlugin("vcs", commandOf("vcs-log")),
    ]);

    expect(answer?.("github-file")).toBe("github");
    expect(answer?.("vcs-log")).toBe("vcs");
    expect(answer?.("no-such-command")).toBe("");
  });

  test("a command is registered as itself, and claims no door to the model", () => {
    const host = createPluginHost([commandsPlugin("duck", commandOf("duckdb"))]);

    expect(host.slots.commands.map((command) => command.name)).toEqual([
      "duckdb",
    ]);
    expect(host.slots.agent).toEqual([]);
    expect(host.contributionsFor("duck").commands).toEqual(["duckdb"]);
    expect(host.contributionsFor("duck").agent).toEqual([]);
  });

  test("the model is handed one door, and the command that is not it stays a command", () => {
    const host = createPluginHost([
      interpreterPlugin("nu", "nu"),
      commandsPlugin("todo", commandOf("todos")),
    ]);

    expect(host.slots.agent.map((command) => command.name)).toEqual(["nu"]);
    expect(host.slots.commands.map((command) => command.name)).toEqual([
      "todos",
    ]);
  });

  test("the host answers what a plugin states beside its command", () => {
    let stated: ((commandName: string) => string[]) | undefined;
    const host = createPluginHost([
      definePlugin(
        "guardrails",
        {
          title: "Guardrails",
          summary: "states advice beside the command it owns",
          icon: "terminal",
          category: "agent",
        },
        (app) => {
          stated = app.commands.guidelines;
          app.commands.register(
            commandOf("guardrails-test", {
              promptGuidelines: ["Run the suite after a rule changes."],
            }),
          );
        },
      ),
    ]);

    expect(stated?.("guardrails-test")).toEqual([
      "Run the suite after a rule changes.",
    ]);
    expect(stated?.("no-such-command")).toEqual([]);
  });

  test("a second door to the model is refused where it is written", () => {
    expect(() =>
      createPluginHost([
        interpreterPlugin("nu", "nu"),
        interpreterPlugin("shell", "run-line"),
      ]),
    ).toThrow(/second door/);
  });

  test("a command registered outside mu's list can still be given its mark", () => {
    const band = definePlugin(
      "shell",
      {
        title: "Shell",
        summary: "marks a line it ran itself",
        icon: "terminal",
        category: "agent",
      },
      (app) => {
        app.commands.mark("run-line", "terminal");
      },
    );
    const host = createPluginHost([band]);
    expect(host.slots.toolIcons.get("run-line")).toBe("terminal");
  });

  test("a mark with no glyph is refused where it is written", () => {
    const band = definePlugin(
      "shell",
      {
        title: "Shell",
        summary: "marks nothing",
        icon: "terminal",
        category: "agent",
      },
      (app) => {
        app.commands.mark("run-line", "  ");
      },
    );
    expect(() => createPluginHost([band])).toThrow(/no glyph/);
  });
});

describe("the pages a build ships", () => {
  const page = (over: Record<string, unknown> = {}) => ({
    name: "memory",
    description: "keep what the project durably knows",
    body: "# Memory\n\nRead before writing.",
    ...over,
  });

  const author = (
    plugin: string,
    run: (app: Parameters<ReturnType<typeof definePlugin>["setup"]>[0]) => void,
  ) =>
    definePlugin(
      plugin,
      {
        title: "Author",
        summary: "offers one page, for the registration test",
        icon: "library",
        category: "agent",
      },
      run,
    );

  test("a page a plugin writes in code lands named by who wrote it", () => {
    const host = createPluginHost([
      author("memory", (app) => app.memory.register(page())),
    ]);

    expect(host.slots.memory).toEqual([
      {
        plugin: "memory",
        name: "memory",
        description: "keep what the project durably knows",
        body: "# Memory\n\nRead before writing.",
        related: [],
      },
    ]);
    expect(host.contributionsFor("memory").memory).toEqual(["memory"]);
  });

  test("one name means one plugin, and the second is named in the refusal", () => {
    const host = () =>
      createPluginHost([
        author("memory", (app) => app.memory.register(page())),
        author("notes", (app) => app.memory.register(page())),
      ]);
    expect(host).toThrow(/notes.*page "memory"/);
  });

  test("a page has to be named by a word a reader can type", () => {
    expect(() =>
      createPluginHost([
        author("memory", (app) =>
          app.memory.register(page({ name: "how to remember" })),
        ),
      ]),
    ).toThrow(/not a slug/);
  });

  test("the index has room for one line, so a page that needs a paragraph is refused", () => {
    expect(() =>
      createPluginHost([
        author("memory", (app) =>
          app.memory.register(page({ description: "two\nlines" })),
        ),
      ]),
    ).toThrow(/one line/);
  });

  test("a name with nothing behind it is a promise the window cannot keep", () => {
    expect(() =>
      createPluginHost([
        author("memory", (app) => app.memory.register(page({ body: "   " }))),
      ]),
    ).toThrow(/no body/);
  });

  test("the index is read when asked, so a page offered by a later plugin is in it", () => {
    let read: (() => MemoryPage[]) | undefined;
    const early = author("early", (app) => {
      read = app.memory.sources;
    });

    createPluginHost([
      early,
      author("memory", (app) => app.memory.register(page())),
    ]);

    expect(read?.().map((entry) => entry.name)).toEqual(["memory"]);
  });
});

const reading = (over: Partial<Lens> = {}): Lens => ({
  id: "patch",
  name: "patch",
  match: () => 1,
  read: () => null,
  ...over,
});

const shapeRule = (over: Partial<CallRule> = {}): CallRule => ({
  id: "file-slice",
  name: "file slice",
  tools: ["*"],
  match: () => 1,
  read: () => null,
  ...over,
});

const readerPlugin = (
  name: string,
  options: {
    lens?: Partial<Lens>;
    rule?: Partial<CallRule>;
    drawer?: boolean;
  } = {},
) =>
  definePlugin(
    name,
    {
      title: "Reader",
      summary: "one lens registration, for the host test",
      icon: "visibility",
      category: "surface",
    },
    (app) => {
      if (options.lens !== undefined)
        app.lenses.register(reading(options.lens));
      if (options.rule !== undefined) app.lenses.rules(shapeRule(options.rule));
      if (options.drawer !== false)
        app.log.rows({
          key: `shape-${name}`,
          owns: () => true,
          claim: "shape",
          preview: () => null,
        });
    },
  );

describe("the readers of an answer a host will take", () => {
  test("a plugin's lens is kept, named, and counted against it", () => {
    const host = createPluginHost([
      readerPlugin("vcs", { lens: { rank: 10 } }),
    ]);
    expect(host.slots.lenses.map((entry) => entry.lens.id)).toEqual(["patch"]);
    expect(host.contributionsFor("vcs").lenses).toEqual(["patch"]);
  });

  test("a reader's rank rides with it, and one that names none sits at 0", () => {
    const host = createPluginHost([
      readerPlugin("first", { lens: { rank: 10 } }),
      readerPlugin("second", { lens: { id: "columns", name: "table" } }),
    ]);
    const ranks = host.slots.lenses.map(
      (entry) => `${entry.lens.id}:${String(entry.rank)}`,
    );
    expect(ranks).toEqual(["patch:10", "columns:0"]);
  });

  test("one id means one reader, and the second plugin is refused by name", () => {
    expect(() =>
      createPluginHost([
        readerPlugin("vcs", { lens: {} }),
        readerPlugin("code-quality", { lens: {} }),
      ]),
    ).toThrow(/code-quality.*patch/s);
  });

  test("a rule and a lens share one name space, because one id names one reading", () => {
    expect(() =>
      createPluginHost([
        readerPlugin("core", { rule: { id: "patch", tools: ["*"] } }),
        readerPlugin("vcs", { lens: { id: "patch" } }),
      ]),
    ).toThrow(/already has it/);
  });

  test("a reader that cannot answer one of the two questions is refused", () => {
    expect(() =>
      createPluginHost([readerPlugin("vcs", { lens: { read: undefined } })]),
    ).toThrow(/matcher and a reader/);
    expect(() =>
      createPluginHost([readerPlugin("vcs", { rule: { match: undefined } })]),
    ).toThrow(/matcher and a reader/);
  });

  test("a reader that names itself nothing is refused where it is written", () => {
    expect(() =>
      createPluginHost([readerPlugin("vcs", { lens: { name: "  " } })]),
    ).toThrow(/names itself nothing/);
  });

  test("a rule that names no tool is refused, because it would be offered every call", () => {
    expect(() =>
      createPluginHost([readerPlugin("vcs", { rule: { tools: [] } })]),
    ).toThrow(/names no tool/);
    expect(() =>
      createPluginHost([readerPlugin("vcs", { rule: { tools: ["  "] } })]),
    ).toThrow(/names no tool/);
  });

  test("a rule's tools are folded, because the log folds the tool it asks about", () => {
    const host = createPluginHost([
      readerPlugin("core", { rule: { tools: ["Read"] } }),
    ]);
    expect(host.slots.rules[0]?.rule.tools).toEqual(["read"]);
  });

  test("a reader with no shape row to draw it starts, and prints nothing", () => {
    const host = createPluginHost([
      readerPlugin("vcs", { lens: {}, drawer: false }),
    ]);

    expect(host.slots.lenses.map((entry) => entry.lens.id)).toEqual(["patch"]);
    expect(host.slots.rows).toEqual([]);
  });

  test("the plugin that draws the shape rows can be switched off alone", () => {
    const host = createPluginHost(
      [
        readerPlugin("core", { lens: {}, drawer: false }),
        readerPlugin("lenses", { lens: { id: "json", name: "json" } }),
      ],
      { disarmed: ["lenses"] },
    );

    expect(host.plugins.map((plugin) => plugin.name)).toEqual(["core"]);
    expect(host.slots.lenses.map((entry) => entry.lens.id)).toEqual(["patch"]);
    expect(host.slots.rows).toEqual([]);
  });

  test("the readers are read when asked, so a plugin loaded later is in the table", () => {
    let read: (() => LensSources) | undefined;
    const engine = readerPlugin("lenses", {
      lens: { id: "json", name: "json" },
    });
    const early = definePlugin(
      "engine",
      {
        title: "Engine",
        summary: "reads the table late, for this test",
        icon: "visibility",
        category: "surface",
      },
      (app) => {
        read = app.lenses.sources;
      },
    );

    createPluginHost([early, engine, readerPlugin("vcs", { lens: {} })]);

    expect(read?.().lenses.map((entry) => entry.lens.id)).toEqual([
      "json",
      "patch",
    ]);
  });
});

const runnerOf = (over: Partial<TestProvider> = {}): TestProvider => ({
  id: "alpha",
  tell: /^ALPHA RESULT/,
  evidence: ["alpha"],
  read: () => null,
  ...over,
});

const runnerPlugin = (name: string, ...providers: TestProvider[]) =>
  definePlugin(
    name,
    {
      title: "Runners",
      summary: "registers test runners, for the registration test",
      icon: "grid-view",
      category: "surface",
    },
    (app) => {
      app.testing.register(...providers);
    },
  );

describe("the test runners a host will take", () => {
  test("a plugin's runner is kept, named, and counted against it", () => {
    const host = createPluginHost([runnerPlugin("typescript", runnerOf())]);

    expect(host.slots.testing.map((entry) => entry.provider.id)).toEqual([
      "alpha",
    ]);
    expect(host.contributionsFor("typescript").testing).toEqual(["alpha"]);
  });

  test("the runner's name is kept lower-case, because two plugins spell one runner two ways", () => {
    const host = createPluginHost([
      runnerPlugin("typescript", runnerOf({ id: "Vitest" })),
    ]);

    expect(host.slots.testing[0]?.provider.id).toBe("vitest");
  });

  test("two plugins cannot take one runner", () => {
    expect(() =>
      createPluginHost([
        runnerPlugin("typescript", runnerOf()),
        runnerPlugin("lenses", runnerOf()),
      ]),
    ).toThrow(/test runner "alpha": typescript already has it/);
  });

  test("a runner with no tell is refused, because the table would parse every answer with it", () => {
    expect(() =>
      createPluginHost([
        runnerPlugin("lenses", runnerOf({ tell: undefined as never })),
      ]),
    ).toThrow(/names no tell/);
  });

  test("a runner that names no word that says it ran is refused", () => {
    expect(() =>
      createPluginHost([runnerPlugin("lenses", runnerOf({ evidence: [] }))]),
    ).toThrow(/names no command word/);
  });

  test("the table is read when asked, so the row built first reads the runners registered last", () => {
    let read: (() => readonly TestProvider[]) | undefined;
    const row = definePlugin(
      "core",
      {
        title: "Row",
        summary: "reads the runners late, for this test",
        icon: "visibility",
        category: "surface",
      },
      (app) => {
        read = app.testing.providers;
      },
    );

    createPluginHost([
      row,
      runnerPlugin("typescript", runnerOf({ id: "vitest" })),
      runnerPlugin("lenses", runnerOf({ id: "cargo" })),
    ]);

    expect(read?.().map((provider) => provider.id)).toEqual([
      "vitest",
      "cargo",
    ]);
  });
});

const formatterOf = (over: Partial<Formatter> = {}): Formatter => ({
  id: "prettier",
  handles: () => true,
  format: async () => undefined,
  ...over,
});

const linterOf = (over: Partial<Linter> = {}): Linter => ({
  id: "tsc",
  handles: () => true,
  lint: async () => null,
  ...over,
});

const checksPlugin = (
  name: string,
  options: { formatter?: Partial<Formatter>; linter?: Partial<Linter> } = {},
) =>
  definePlugin(
    name,
    {
      title: "Checks",
      summary: "registers a formatter and a linter, for the host test",
      icon: "build",
      category: "project",
    },
    (app) => {
      if (options.formatter !== undefined)
        app.checks.registerFormatter(formatterOf(options.formatter));
      if (options.linter !== undefined)
        app.checks.registerLinter(linterOf(options.linter));
    },
  );

describe("the formatters and linters a host will take", () => {
  test("a plugin's formatter and linter are kept, named, and counted against it", () => {
    const host = createPluginHost([
      checksPlugin("typescript", { formatter: {}, linter: {} }),
    ]);

    expect(host.slots.formatters.map((entry) => entry.formatter.id)).toEqual([
      "prettier",
    ]);
    expect(host.slots.linters.map((entry) => entry.linter.id)).toEqual(["tsc"]);
    expect(host.contributionsFor("typescript").formatters).toEqual([
      "prettier",
    ]);
    expect(host.contributionsFor("typescript").linters).toEqual(["tsc"]);
  });

  test("an id is kept lower-case, because two plugins spell one check two ways", () => {
    const host = createPluginHost([
      checksPlugin("typescript", { formatter: { id: "Prettier" } }),
    ]);

    expect(host.slots.formatters[0]?.formatter.id).toBe("prettier");
  });

  test("one id means one formatter, and the second plugin is refused by name", () => {
    expect(() =>
      createPluginHost([
        checksPlugin("typescript", { formatter: {} }),
        checksPlugin("rust", { formatter: {} }),
      ]),
    ).toThrow(/rust.*formatter "prettier": typescript already has it/);
  });

  test("one id means one linter, and the second plugin is refused by name", () => {
    expect(() =>
      createPluginHost([
        checksPlugin("typescript", { linter: {} }),
        checksPlugin("rust", { linter: {} }),
      ]),
    ).toThrow(/rust.*linter "tsc": typescript already has it/);
  });

  test("a linter may wear a formatter's name, because the two tables never meet", () => {
    const host = createPluginHost([
      checksPlugin("typescript", {
        formatter: { id: "prettier" },
        linter: { id: "prettier" },
      }),
    ]);

    expect(host.slots.formatters[0]?.formatter.id).toBe("prettier");
    expect(host.slots.linters[0]?.linter.id).toBe("prettier");
  });

  test("a check with no id is refused, because a refusal needs a name to print", () => {
    expect(() =>
      createPluginHost([checksPlugin("typescript", { formatter: { id: "" } })]),
    ).toThrow(/no id/);
    expect(() =>
      createPluginHost([checksPlugin("typescript", { linter: { id: "  " } })]),
    ).toThrow(/no id/);
  });

  test("an id that is not a slug is refused by who wrote it", () => {
    expect(() =>
      createPluginHost([
        checksPlugin("typescript", { formatter: { id: "Prettier Formatter" } }),
      ]),
    ).toThrow(/not a slug/);
  });

  test("a formatter that names no file it handles is refused", () => {
    expect(() =>
      createPluginHost([
        checksPlugin("typescript", {
          formatter: { handles: undefined as never },
        }),
      ]),
    ).toThrow(/names no file it handles/);
  });

  test("a formatter with nothing to run is refused", () => {
    expect(() =>
      createPluginHost([
        checksPlugin("typescript", {
          formatter: { format: undefined as never },
        }),
      ]),
    ).toThrow(/without the format to run/);
  });

  test("a linter that names no file it handles is refused", () => {
    expect(() =>
      createPluginHost([
        checksPlugin("typescript", {
          linter: { handles: undefined as never },
        }),
      ]),
    ).toThrow(/names no file it handles/);
  });

  test("a linter with nothing to run is refused", () => {
    expect(() =>
      createPluginHost([
        checksPlugin("typescript", {
          linter: { lint: undefined as never },
        }),
      ]),
    ).toThrow(/without the lint to run/);
  });

  test("the table is read when asked, so the checks registered last are in it", () => {
    checkSwitches.format = true;
    checkSwitches.lint = true;

    let read: (() => CheckSources) | undefined;
    const early = definePlugin(
      "core",
      {
        title: "Checks",
        summary: "reads the checks late, for this test",
        icon: "build",
        category: "core",
      },
      (app) => {
        read = app.checks.sources;
      },
    );

    createPluginHost([
      early,
      checksPlugin("typescript", { formatter: {}, linter: {} }),
    ]);

    expect(read?.().formatters.map((formatter) => formatter.id)).toEqual([
      "prettier",
    ]);
    expect(read?.().linters.map((linter) => linter.id)).toEqual(["tsc"]);
  });

  const tableOf = (switches: {
    format?: boolean;
    lint?: boolean;
  }): (() => CheckSources) => {
    checkSwitches.format = switches.format ?? false;
    checkSwitches.lint = switches.lint ?? false;

    let read: (() => CheckSources) | undefined;
    const reader = definePlugin(
      "core",
      {
        title: "Checks",
        summary: "reads back the checks a write will run, for this test",
        icon: "build",
        category: "core",
      },
      (app) => {
        read = app.checks.sources;
      },
    );

    createPluginHost([
      reader,
      checksPlugin("typescript", { formatter: {}, linter: {} }),
    ]);

    if (read === undefined) throw new Error("the reader took no checks table");
    return read;
  };

  test("a switch that stands off keeps that check out of the table", () => {
    const read = tableOf({});

    expect(read().formatters).toEqual([]);
    expect(read().linters).toEqual([]);
  });

  test("auto-format on answers the formatters alone", () => {
    const read = tableOf({ format: true });

    expect(read().formatters.map((formatter) => formatter.id)).toEqual([
      "prettier",
    ]);
    expect(read().linters).toEqual([]);
  });

  test("auto-lint on answers the linters alone", () => {
    const read = tableOf({ lint: true });

    expect(read().formatters).toEqual([]);
    expect(read().linters.map((linter) => linter.id)).toEqual(["tsc"]);
  });
});
