import type { AdwaitaTheme, IconName } from "adwaita-gpuix";
import type {
  ComposerPanelRow,
  ComposerRowFigure,
} from "../../components/composer/Composer";
import {
  host,
  plugins,
  refusedFolders,
  type PluginOrigin,
} from "../../../registry";
import type { PluginBrief } from "./manifest";
import { PLUGIN_CATEGORY_LABEL } from "./manifest";
import type { PluginContributions } from "./host";
import { pluginArmFile, pluginArming } from "./store";
import { panelInset } from "../composer/chrome";
import { proportionalCharsFor, proportionalTextWidth } from "../ui/tokens";
import { figuresRunWidthOf } from "../composer/panelColumns";

// A plugin that is not part of this build came off a folder, and the row says
// which one it answers to.
const ORIGIN_WORD: Record<PluginOrigin, string | undefined> = {
  "built-in": undefined,
  config: "mu's settings",
  project: "this folder",
};

const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

const CONTRIBUTIONS: readonly {
  icon: IconName;
  count: (contributions: PluginContributions) => number;
}[] = [
  { icon: "build", count: (c) => c.commands.length },
  {
    icon: "viewAgenda",
    count: (c) => c.panels.length + c.composerCommands.length,
  },
  {
    icon: "article",

    count: (c) => c.rows.length + c.banners.length + c.blocks + c.lenses.length,
  },

  { icon: "extension", count: (c) => c.extensions + c.memory.length },
];

function contributionFigures(
  contributions: PluginContributions,
  armed: boolean,
): ComposerRowFigure[] {
  return CONTRIBUTIONS.map((kind) => ({
    icon: kind.icon,
    text: String(armed ? kind.count(contributions) : 0),
  }));
}

function pluginToolNames(name: string): string[] {
  return host().contributionsFor(name).commands;
}

export type PluginPanelRow = Extract<ComposerPanelRow, { kind: "option" }>;

const searchable = (plugin: PluginBrief, name: string): string =>
  [
    plugin.name,
    plugin.identity.title,
    plugin.identity.summary,
    PLUGIN_CATEGORY_LABEL[plugin.identity.category],
    pluginToolNames(name).join(" "),
  ]
    .join(" ")
    .toLowerCase();

const SUMMARY_FLOOR = 24;

// The counts of every row stand in one run, so the room they take is the widest
// run in the list, not one column per count.
const widestRunOf = (
  t: AdwaitaTheme,
  contributions: readonly PluginContributions[],
): number =>
  Math.max(
    0,
    ...contributions.map((one) =>
      figuresRunWidthOf(t, contributionFigures(one, true)),
    ),
  );

interface RowFit {
  chars: number;
}

function fitRow(
  t: AdwaitaTheme,
  band: number,
  plugins: readonly PluginBrief[],
  contributions: readonly PluginContributions[],
): RowFit {
  const gap = t.control.listRowGap;
  const ink = band - panelInset(t) * 2;
  const lead =
    t.control.compactIconSize +
    gap +
    proportionalTextWidth(
      t,
      Math.max(...plugins.map((p) => p.identity.title.length)),
      t.type.caption,
    );
  const run = widestRunOf(t, contributions);

  const state = t.control.compactIconSize + gap;

  return {
    chars: proportionalCharsFor(
      t,
      ink - lead - run - state - gap * 3,
      t.type.caption,
    ),
  };
}

export interface PluginRowFit {
  theme?: AdwaitaTheme;

  width?: number | undefined;
}

export function pluginPanelRows(
  query = "",
  fit: PluginRowFit = {},
): PluginPanelRow[] {
  const needle = query.trim().toLowerCase();
  const shown = plugins().filter(
    (plugin) =>
      needle === "" || searchable(plugin, plugin.name).includes(needle),
  );

  const listed = shown.map((plugin) => ({
    plugin,
    contributions: host().contributionsFor(plugin.name),
  }));
  const shape =
    fit.theme === undefined
      ? { chars: Number.MAX_SAFE_INTEGER }
      : fitRow(
          fit.theme,
          fit.width ?? Number.MAX_SAFE_INTEGER,
          shown,
          listed.map((entry) => entry.contributions),
        );
  return listed.map(({ plugin, contributions }) => {
    const on = pluginArming.isOn(plugin.name);
    return {
      kind: "option",
      key: plugin.name,
      label: plugin.identity.title,
      icon: plugin.identity.icon,

      // A plugin that is not part of this build came from a folder, and the row
      // says which one it answers to.
      caption: ORIGIN_WORD[plugin.origin],
      description:
        shape.chars >= SUMMARY_FLOOR
          ? clipSummary(plugin.identity.summary, shape.chars)
          : undefined,
      figures: contributionFigures(contributions, on),
      picked: on,
    } satisfies ComposerPanelRow;
  });
}

const clipSummary = (summary: string, chars: number): string => {
  if (summary.length <= chars) return summary;
  const cut = summary.slice(0, Math.max(0, chars - 1));
  const whole = cut.slice(0, cut.lastIndexOf(" "));
  return `${whole === "" ? cut : whole}…`;
};

export function pluginStatusText(query: string, shown: number): string {
  const thisBuild = plugins();
  const refused = refusedFolders();
  const armed = thisBuild.filter((plugin) => pluginArming.isOn(plugin.name))
    .length;
  const off = thisBuild.length - armed;
  const head =
    query.trim() === ""
      ? `${plural(thisBuild.length, "plugin")} · ${armed} armed`
      : `${plural(shown, "match")} of ${plural(thisBuild.length, "plugin")}`;

  // A plugin folder the app could not take is the one thing in this panel the
  // person did write by hand, so the reason stands where they can read it.
  const trouble =
    refused.length === 0
      ? ""
      : ` · ${plural(refused.length, "plugin folder", "plugin folders")}${
          refused.length === 1 ? ` refused: ${refused[0]?.reason ?? ""}` : " refused"
        }`;
  return `${head}${off > 0 ? ` · ${plural(off, "plugin")} off` : ""}${trouble} · switches apply at the next start · ${pluginArmFile()}`;
}

export function pluginsEmptyText(query: string): string {
  return query.trim() === ""
    ? "this build declares no plugins"
    : `no plugin matches ${JSON.stringify(query)}`;
}

export function togglePlugin(name: string): string {
  return pluginArming.toggle(name);
}
