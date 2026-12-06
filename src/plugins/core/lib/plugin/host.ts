import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { coreAnswersDeleteFor, type ComposerTarget } from "../composer/mode";
import { hasChord } from "../../../../keybindings/manager";
import type {
  BannerBlockSurface,
  CommandSurface,
  LogBlockSurface,
  PrintedAnswerSurface,
  PanelSurface,
  PluginRegistration,
  PluginSetup,
  MemoryPageSurface,
  ToolRowSurface,
  Command,
  CommandSlot,
} from "./manifest";
import type { CallRule, Lens } from "../lenses/types";
import type { TestProvider } from "../testing/types";
import type { ToolTranscriptItem } from "../agent/transcriptState";
import { sourcesToRun } from "../checks/switches";
import type { CheckSources, Formatter, Linter } from "../checks/types";
import type { ToolBandTone } from "../ui/transcriptLayout";
import type { JSX } from "react";
import type { IconName } from "adwaita-gpuix";

const MEMORY_PAGE_NAME = /^[a-z0-9][a-z0-9._-]*$/;

const LENS_ID = /^[a-z0-9][a-z0-9._-]*$/;

const readerIdOf = (at: string, kind: string, id: unknown): string => {
  const slug = typeof id === "string" ? id.trim().toLowerCase() : "";
  if (slug === "")
    throw new Error(
      `${at} registered a ${kind} with no id — a refusal and a count need a name to print`,
    );
  if (!LENS_ID.test(slug))
    throw new Error(
      `${at}'s ${kind} ${JSON.stringify(slug)} is not a slug — a name holds lower-case letters, digits, dots, underscores and dashes`,
    );
  return slug;
};

const readerNameOf = (
  at: string,
  kind: string,
  id: string,
  name: unknown,
): string => {
  if (typeof name !== "string" || name.trim() === "")
    throw new Error(
      `${at}'s ${kind} ${JSON.stringify(id)} names itself nothing — the table and its tests read the name`,
    );
  return name.trim();
};

const readerAnswersOf = (
  at: string,
  kind: string,
  id: string,
  reader: { match?: unknown; read?: unknown },
): void => {
  if (typeof reader?.match !== "function" || typeof reader?.read !== "function")
    throw new Error(
      `${at} registered the ${kind} ${JSON.stringify(id)} without both a matcher and a reader`,
    );
};

const rankOf = (surface: { rank?: number }): number =>
  typeof surface.rank === "number" && Number.isFinite(surface.rank)
    ? surface.rank
    : 0;

export interface PluginSlots {
  // What the plugins declare. A command is the unit of this app: it names itself,
  // states itself in its own words, and runs itself, all in the plugin that owns
  // it. `nu` runs them, and nothing under `nu` knows any of their names.
  commands: CommandSlot[];

  // The one thing this app hands the model as a callable: `nu`, the interpreter.
  // Everything else is reached through it. A second claim on this slot is refused.
  agent: CommandSlot[];

  toolIcons: Map<string, IconName>;

  extensions: ExtensionFactory[];

  rows: ToolRowSurface[];

  lenses: RegisteredLens[];

  rules: RegisteredRule[];

  testing: RegisteredProvider[];

  formatters: RegisteredFormatter[];

  linters: RegisteredLinter[];

  blocks: {
    plugin: string;
    draw: (item: ToolTranscriptItem) => JSX.Element | null;

    tone: ToolBandTone;

    replacesAnswer: boolean;
  }[];

  answers: {
    plugin: string;
    key: string;
    surface: PrintedAnswerSurface;
  }[];

  panels: PanelSurface[];

  composerCommands: CommandSurface[];

  banners: BannerBlockSurface[];

  memory: MemoryPage[];
}

export interface RegisteredLens {
  plugin: string;
  rank: number;
  lens: Lens;
}

export interface RegisteredProvider {
  plugin: string;
  provider: TestProvider;
}

export interface RegisteredRule {
  plugin: string;
  rank: number;
  rule: CallRule;
}

export interface RegisteredFormatter {
  plugin: string;

  formatter: Formatter;
}

export interface RegisteredLinter {
  plugin: string;

  linter: Linter;
}

export interface LensSources {
  lenses: RegisteredLens[];
  rules: RegisteredRule[];
}

export interface MemoryPage {
  plugin: string;
  name: string;
  description: string;
  body: string;

  related: string[];
}

export interface PluginApi {
  readonly plugin: string;

  /**
   * The commands this plugin owns. Each one carries its own name, its own one
   * line, its own parameters and its own run: the host keeps no list of them, and
   * no plugin declares a command it does not own.
   */
  commands: {
    register(...command: CommandSlot[]): void;

    mark(commandName: string, icon: IconName): void;

    names(): string[];

    /**
     * Which plugin a command belongs to. A command's category is the plugin that
     * declares it, so the answer comes from the registration, and no other
     * plugin has to know anyone's name.
     */
    owner(commandName: string): string;

    /**
     * What the plugin states beside its own command: the advice it writes in
     * its own sentences. The host keeps no list of commands; the answer comes
     * from the command that was registered.
     */
    guidelines(commandName: string): string[];
  };

  /**
   * The one callable this app gives the model: the interpreter that runs the
   * commands. Declaring a second one is refused — a plugin adds a capability by
   * declaring a command, never by handing the model another door.
   */
  agent: {
    tool(...command: CommandSlot[]): void;

    names(): string[];
  };

  extensions: {
    register(...factory: ExtensionFactory[]): void;
  };

  log: {
    rows(surface: ToolRowSurface): void;

    block(surface: LogBlockSurface): void;

    answer(surface: PrintedAnswerSurface): void;

    answers(): readonly PrintedAnswerSurface[];
  };

  lenses: {
    register(...lens: Lens[]): void;

    rules(...rule: CallRule[]): void;

    sources(): LensSources;
  };

  testing: {
    register(...providers: TestProvider[]): void;

    providers(): readonly TestProvider[];
  };

  checks: {
    registerFormatter(...formatters: Formatter[]): void;

    registerLinter(...linters: Linter[]): void;

    sources(): CheckSources;
  };

  composer: {
    panel(surface: PanelSurface): void;

    command(surface: CommandSurface): void;

    names(): string[];
  };

  banner: {
    register(...block: BannerBlockSurface[]): void;
  };

  memory: {
    register(...pages: MemoryPageSurface[]): void;

    sources(): MemoryPage[];
  };
}

export interface PluginContributions {
  commands: string[];

  /** The one command this plugin declares as the model's door: `nu` owns it. */
  agent: string[];
  panels: ComposerTarget[];
  composerCommands: string[];
  rows: string[];

  lenses: string[];

  testing: string[];

  formatters: string[];

  linters: string[];
  extensions: number;
  blocks: number;

  banners: string[];

  memory: string[];
}

export interface PluginHostOptions {
  disarmed?: readonly string[];
}

export interface PluginHost {
  readonly plugins: readonly PluginRegistration[];

  // The plugins the person switched off. Their modules were never fetched, so
  // all the host knows of them is the name.
  readonly disarmed: readonly string[];

  readonly slots: PluginSlots;

  contributionsFor(name: string): PluginContributions;
}

export function createPluginHost(
  plugins: readonly PluginRegistration[],
  options: PluginHostOptions = {},
): PluginHost {
  const off = new Set(options.disarmed ?? []);
  const slots: PluginSlots = {
    commands: [],
    toolIcons: new Map<string, IconName>(),
    agent: [],
    extensions: [],
    rows: [],
    lenses: [],
    rules: [],
    testing: [],
    formatters: [],
    linters: [],
    blocks: [],
    answers: [],
    panels: [],
    composerCommands: [],
    banners: [],
    memory: [],
  };
  const owners = new Map<string, string>();
  const panelTargets = new Map<string, string>();

  const chords = new Map<string, string>();
  const commandNames = new Map<string, string>();

  const descents: {
    target: ComposerTarget;
    from: ComposerTarget;
    plugin: string;
  }[] = [];
  const bannerIds = new Map<string, string>();

  const pageNames = new Map<string, string>();
  const rowKeys = new Set<string>();
  const answerKeys = new Set<string>();
  let answerViews: readonly PrintedAnswerSurface[] = [];

  const readerIds = new Map<string, string>();

  const providerIds = new Map<string, string>();
  const formatterIds = new Map<string, string>();
  const linterIds = new Map<string, string>();
  const contributions = new Map<string, PluginContributions>();

  const contributionOf = (plugin: string): PluginContributions => {
    const found = contributions.get(plugin);
    if (found !== undefined) return found;
    const fresh: PluginContributions = {
      commands: [],
      agent: [],
      panels: [],
      composerCommands: [],
      rows: [],
      lenses: [],
      testing: [],
      formatters: [],
      linters: [],
      extensions: 0,
      blocks: 0,
      banners: [],
      memory: [],
    };
    contributions.set(plugin, fresh);
    return fresh;
  };

  const claim = (
    taken: Map<string, string>,
    name: string,
    what: string,
    plugin: string,
  ): void => {
    const owner = taken.get(name);
    if (owner !== undefined)
      throw new Error(
        `plugin ${plugin} cannot take ${what} ${JSON.stringify(name)}: ${owner} already has it`,
      );
    taken.set(name, plugin);
  };

  const apiFor = (plugin: string): PluginApi => ({
    plugin,
    commands: {
      mark(commandName: string, icon: IconName): void {
        const name = commandName?.trim() ?? "";
        if (name === "")
          throw new Error(`plugin ${plugin} marked a command with no name`);
        if (typeof icon !== "string" || icon.trim() === "")
          throw new Error(
            `plugin ${plugin} marked the command ${JSON.stringify(name)} with no glyph`,
          );
        slots.toolIcons.set(name.toLowerCase(), icon);
      },
      names(): string[] {
        return slots.commands.map((command) => command.name);
      },
      guidelines(commandName: string): string[] {
        const name = commandName?.trim().toLowerCase() ?? "";
        const found = [...slots.agent, ...slots.commands].find(
          (command) => command.name.trim().toLowerCase() === name,
        );
        return [...(found?.promptGuidelines ?? [])];
      },

      owner(commandName: string): string {
        const name = commandName?.trim().toLowerCase() ?? "";
        for (const [registered, plugin] of owners)
          if (registered.toLowerCase() === name) return plugin;
        return "";
      },
      register(...commands: CommandSlot[]): void {
        for (const command of commands) {
          const name = command?.name ?? "";
          if (name.trim() === "")
            throw new Error(`plugin ${plugin} registered a command with no name`);
          if (typeof command?.icon !== "string" || command.icon.trim() === "")
            throw new Error(
              `plugin ${plugin} registered the command ${JSON.stringify(name)} without the mark its log row wears`,
            );
          claim(owners, name, "command", plugin);
          slots.toolIcons.set(name.toLowerCase(), command.icon);
          slots.commands.push(command);
          contributionOf(plugin).commands.push(name);
        }
      },
    },
    agent: {
      tool(...commands: CommandSlot[]): void {
        for (const command of commands) {
          const name = command?.name ?? "";
          if (slots.agent.length > 0)
            throw new Error(
              `plugin ${plugin} declared ${JSON.stringify(name)} as a second door to the model: this app hands the model ${JSON.stringify(slots.agent[0]?.name)} alone, and every other capability arrives as a command`,
            );
          claim(owners, name, "command", plugin);
          if (typeof command?.icon === "string" && command.icon.trim() !== "")
            slots.toolIcons.set(name.toLowerCase(), command.icon);
          slots.agent.push(command);
          contributionOf(plugin).agent.push(name);
        }
      },
      names(): string[] {
        return slots.agent.map((command) => command.name);
      },
    },
    extensions: {
      register(...factories: ExtensionFactory[]): void {
        for (const factory of factories) {
          if (typeof factory !== "function")
            throw new Error(
              `plugin ${plugin} registered an extension that is not a factory`,
            );
          slots.extensions.push(factory);
          contributionOf(plugin).extensions += 1;
        }
      },
    },
    log: {
      rows(surface: ToolRowSurface): void {
        if (surface === null || typeof surface.owns !== "function")
          throw new Error(`plugin ${plugin} claimed log rows it cannot name`);
        if (
          surface.body === undefined &&
          surface.row === undefined &&
          surface.preview === undefined
        )
          throw new Error(
            `plugin ${plugin} claimed the log rows ${JSON.stringify(surface.key)} and draws nothing for them`,
          );
        if (rowKeys.has(surface.key))
          throw new Error(
            `plugin ${plugin} took the log surface ${JSON.stringify(surface.key)} twice`,
          );
        rowKeys.add(surface.key);
        slots.rows.push(surface);
        contributionOf(plugin).rows.push(surface.key);
      },
      block(surface: LogBlockSurface): void {
        if (surface === null || typeof surface.draw !== "function")
          throw new Error(
            `plugin ${plugin} registered a block panel that cannot draw`,
          );
        slots.blocks.push({
          plugin,
          draw: surface.draw,
          tone: surface.tone ?? "answer",
          replacesAnswer: surface.replacesAnswer === true,
        });
        contributionOf(plugin).blocks += 1;
      },
      answer(surface: PrintedAnswerSurface): void {
        if (surface === null || typeof surface.draw !== "function")
          throw new Error(
            `plugin ${plugin} registered a printed answer that cannot draw`,
          );
        const key = surface.key?.trim() ?? "";
        if (key === "")
          throw new Error(
            `plugin ${plugin} registered a printed answer no row can name`,
          );
        if (answerKeys.has(key))
          throw new Error(
            `plugin ${plugin} took the printed answer ${JSON.stringify(key)} twice`,
          );
        answerKeys.add(key);
        slots.answers.push({ plugin, key, surface });
        answerViews = slots.answers.map((entry) => entry.surface);
      },
      answers(): readonly PrintedAnswerSurface[] {
        return answerViews;
      },
    },
    lenses: {
      register(...lenses: Lens[]): void {
        for (const lens of lenses) {
          const at = `plugin ${plugin}`;
          const id = readerIdOf(at, "lens", lens?.id);
          const name = readerNameOf(at, "lens", id, lens?.name);
          readerAnswersOf(at, "lens", id, lens);
          claim(readerIds, id, "lens", plugin);
          slots.lenses.push({
            plugin,
            rank: rankOf(lens),
            lens: { ...lens, id, name },
          });
          contributionOf(plugin).lenses.push(id);
        }
      },
      rules(...rules: CallRule[]): void {
        for (const rule of rules) {
          const at = `plugin ${plugin}`;
          const id = readerIdOf(at, "rule", rule?.id);
          const name = readerNameOf(at, "rule", id, rule?.name);
          readerAnswersOf(at, "rule", id, rule);

          const tools = (rule.tools ?? [])
            .map((tool) => (tool ?? "").trim().toLowerCase())
            .filter((tool) => tool !== "");
          if (tools.length === 0)
            throw new Error(
              `${at}'s rule ${JSON.stringify(id)} names no tool — a rule that names none is offered every call, and "any call" is spelled "*"`,
            );
          claim(readerIds, id, "lens", plugin);
          slots.rules.push({
            plugin,
            rank: rankOf(rule),
            rule: { ...rule, id, name, tools },
          });
          contributionOf(plugin).lenses.push(id);
        }
      },
      sources(): LensSources {
        return { lenses: [...slots.lenses], rules: [...slots.rules] };
      },
    },
    testing: {
      register(...providers: TestProvider[]): void {
        for (const provider of providers) {
          const at = `plugin ${plugin}`;
          const id = readerIdOf(at, "test runner", provider?.id);

          if (!(provider?.tell instanceof RegExp))
            throw new Error(
              `${at}'s test runner ${JSON.stringify(id)} names no tell. The tell is the one line only this runner writes, and the table reads it to choose what to parse.`,
            );

          const evidence = (provider.evidence ?? [])
            .map((word) => (word ?? "").trim().toLowerCase())
            .filter((word) => word !== "");
          if (evidence.length === 0)
            throw new Error(
              `${at}'s test runner ${JSON.stringify(id)} names no command word that says it ran.`,
            );
          if (typeof provider?.read !== "function")
            throw new Error(
              `${at} registered the test runner ${JSON.stringify(id)} without a reader — a runner the table can name but never ask what the lines say.`,
            );
          claim(providerIds, id, "test runner", plugin);
          slots.testing.push({
            plugin,
            provider: { ...provider, id, evidence },
          });
          contributionOf(plugin).testing.push(id);
        }
      },

      providers(): readonly TestProvider[] {
        return slots.testing.map((entry) => entry.provider);
      },
    },
    checks: {
      registerFormatter(...formatters: Formatter[]): void {
        for (const formatter of formatters) {
          const at = `plugin ${plugin}`;
          const id = readerIdOf(at, "formatter", formatter?.id);
          if (typeof formatter?.handles !== "function")
            throw new Error(
              `${at}'s formatter ${JSON.stringify(id)} names no file it handles — the app has to know which writes reach it`,
            );
          if (typeof formatter?.format !== "function")
            throw new Error(
              `${at} registered the formatter ${JSON.stringify(id)} without the format to run`,
            );
          claim(formatterIds, id, "formatter", plugin);
          slots.formatters.push({ plugin, formatter: { ...formatter, id } });
          contributionOf(plugin).formatters.push(id);
        }
      },
      registerLinter(...linters: Linter[]): void {
        for (const linter of linters) {
          const at = `plugin ${plugin}`;
          const id = readerIdOf(at, "linter", linter?.id);
          if (typeof linter?.handles !== "function")
            throw new Error(
              `${at}'s linter ${JSON.stringify(id)} names no file it handles — the app has to know which writes reach it`,
            );
          if (typeof linter?.lint !== "function")
            throw new Error(
              `${at} registered the linter ${JSON.stringify(id)} without the lint to run`,
            );
          claim(linterIds, id, "linter", plugin);
          slots.linters.push({ plugin, linter: { ...linter, id } });
          contributionOf(plugin).linters.push(id);
        }
      },
      sources(): CheckSources {
        return sourcesToRun({
          formatters: slots.formatters.map((entry) => entry.formatter),
          linters: slots.linters.map((entry) => entry.linter),
        });
      },
    },
    composer: {
      panel(surface: PanelSurface): void {
        if (surface === null || typeof surface.target !== "string")
          throw new Error(
            `plugin ${plugin} took a composer panel with no target`,
          );
        claim(panelTargets, surface.target, "composer panel", plugin);

        if (surface.wide === true && surface.panel === undefined)
          throw new Error(
            `plugin ${plugin}'s wide panel ${surface.target} registers nothing to draw`,
          );

        // The draft composer is drawn by the panel too: a panel that can stand
        // one has to say what the standing line shows.
        if (surface.compose !== undefined && surface.panel === undefined)
          throw new Error(
            `plugin ${plugin}'s panel ${surface.target} stands a draft composer it draws nothing for`,
          );

        if (
          !coreAnswersDeleteFor(surface.target) &&
          (surface.deletes === undefined) !== (surface.deleteRow === undefined)
        )
          throw new Error(
            `plugin ${plugin}'s panel ${surface.target} ${
              surface.deletes === undefined
                ? "answers a delete it never prints a word for"
                : "prints a delete chip it never answers"
            }`,
          );

        if (surface.descend !== undefined && surface.pick === undefined)
          throw new Error(
            `plugin ${plugin}'s panel ${surface.target} prints a Tab chip its rows cannot answer`,
          );

        if (surface.from !== undefined) {
          if (surface.from === surface.target)
            throw new Error(
              `plugin ${plugin}'s panel ${surface.target} declares itself the panel it descends out of`,
            );
          if ((surface.keybinding?.trim() ?? "") !== "")
            throw new Error(
              `plugin ${plugin}'s panel ${surface.target} descends out of ${surface.from} and takes a chord of its own, so its Escape has no way back`,
            );
          descents.push({
            target: surface.target,
            from: surface.from,
            plugin,
          });
        }

        if (
          surface.keybinding !== undefined &&
          surface.keybinding.trim() !== ""
        )
          claim(chords, surface.keybinding, "keybinding", plugin);
        slots.panels.push(surface);
        contributionOf(plugin).panels.push(surface.target);
      },
      names(): string[] {
        return slots.composerCommands.map((command) => command.name);
      },
      command(surface: CommandSurface): void {
        if (surface === null || surface.name.trim() === "")
          throw new Error(
            `plugin ${plugin} contributed a command with no name`,
          );
        const run = surface.run?.trim() ?? "";
        if (surface.run !== undefined && run === "")
          throw new Error(
            `plugin ${plugin} contributed a command to spawn a command line and named none`,
          );
        if (run !== "" && surface.target !== undefined)
          throw new Error(
            `plugin ${plugin}'s command ${surface.name} names both a surface to open and a command line to spawn`,
          );

        const instruction = surface.instruction?.trim() ?? "";
        if (surface.instruction !== undefined && instruction === "")
          throw new Error(
            `plugin ${plugin} contributed a command to send the agent words and named none`,
          );
        if (
          instruction !== "" &&
          (surface.target !== undefined ||
            run !== "" ||
            surface.act !== undefined)
        )
          throw new Error(
            `plugin ${plugin}'s command ${surface.name} names words to send and something else to do, and the composer cannot do both`,
          );

        if (
          surface.keybinding !== undefined &&
          surface.keybinding.trim() !== "" &&
          !hasChord(surface.keybinding)
        )
          throw new Error(
            `plugin ${plugin}'s command ${surface.name} names the chord ${JSON.stringify(surface.keybinding)}, which is not in the app's keymap`,
          );
        claim(commandNames, surface.name, "command", plugin);
        slots.composerCommands.push(surface);
        contributionOf(plugin).composerCommands.push(surface.name);
      },
    },
    banner: {
      register(...blocks: BannerBlockSurface[]): void {
        for (const block of blocks) {
          const at = `plugin ${plugin}`;
          if (block === null || block.id?.trim() === "")
            throw new Error(
              `${at} declared a banner block with no name — the settings file has to be able to call it`,
            );

          if (typeof block?.content !== "function")
            throw new Error(
              `${at} declared the banner block ${JSON.stringify(block.id)} and draws nothing for it`,
            );

          if (
            block.settings !== undefined &&
            (typeof block.settings !== "object" ||
              block.settings === null ||
              typeof (block.settings as { type?: unknown }).type !== "string")
          )
            throw new Error(
              `${at}'s banner block ${JSON.stringify(block.id)} declares a settings schema that is not a schema`,
            );
          claim(bannerIds, block.id, "banner block", plugin);
          slots.banners.push(block);
          contributionOf(plugin).banners.push(block.id);
        }
      },
    },
    memory: {
      register(...pages: MemoryPageSurface[]): void {
        for (const page of pages) {
          const at = `plugin ${plugin}`;
          const name = page?.name?.trim().toLowerCase() ?? "";
          if (name === "")
            throw new Error(
              `${at} registered a page with no name — the name is what the model asks for`,
            );

          if (!MEMORY_PAGE_NAME.test(name))
            throw new Error(
              `${at}'s page ${JSON.stringify(name)} is not a slug — a page is named by lower-case letters, digits, dots, underscores and dashes`,
            );
          const description = page?.description?.trim() ?? "";
          if (description === "" || description.includes("\n"))
            throw new Error(
              `${at}'s page ${JSON.stringify(name)} needs one line saying what it is for — the index the model reads has room for a line, not a paragraph`,
            );
          if (typeof page?.body !== "string" || page.body.trim() === "")
            throw new Error(
              `${at} registered the page ${JSON.stringify(name)} with no body — a name in an index with nothing behind it is a promise the window cannot keep`,
            );
          claim(pageNames, name, "page", plugin);
          slots.memory.push({
            plugin,
            name,
            description,
            body: page.body,
            related: (page.related ?? [])
              .map((given) => (typeof given === "string" ? given.trim() : ""))
              .filter((given) => given !== ""),
          });
          contributionOf(plugin).memory.push(name);
        }
      },
      sources(): MemoryPage[] {
        return [...slots.memory];
      },
    },
  });

  const loaded: PluginRegistration[] = [];

  for (const plugin of plugins) {
    const setup: PluginSetup = plugin.setup;
    if (typeof setup !== "function")
      throw new Error(`plugin ${plugin.name} has no setup to run`);
    if (off.has(plugin.name)) {
      contributionOf(plugin.name);
      continue;
    }
    contributionOf(plugin.name);
    setup(apiFor(plugin.name));
    loaded.push(plugin);
  }

  // A pane descends out of a panel another plugin took. With every plugin armed
  // a pane whose panel is missing is a bug in this build and the boot stops on
  // it. With a plugin switched off the person removed that panel on purpose: the
  // pane loses its descent, so its Escape cannot walk to a target no plugin
  // draws, and the window starts.
  for (const entry of descents) {
    const parent = slots.panels.find(
      (surface) => surface.target === entry.from,
    );
    if (parent === undefined) {
      if (off.size === 0)
        throw new Error(
          `plugin ${entry.plugin}'s panel ${entry.target} descends out of ${JSON.stringify(entry.from)}, which no plugin took`,
        );

      const pane = slots.panels.find(
        (surface) => surface.target === entry.target,
      );
      if (pane !== undefined) pane.from = undefined;
      continue;
    }

    if (parent.paneServices === undefined)
      throw new Error(
        `plugin ${entry.plugin}'s panel ${entry.target} descends out of ${JSON.stringify(entry.from)}, which names no services for a pane of it`,
      );
  }

  return {
    plugins: loaded,
    disarmed: [...off],
    slots,
    contributionsFor: (name: string) => contributionOf(name),
  };
}
