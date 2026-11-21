import type { TranscriptItem } from "../../lib/agent/transcriptState";
import {
  answer,
  ran,
  userTurn,
  usage,
} from "../../../../../test/fixtures/turn";

const PLUGIN_FOLDERS = [
  "core",
  "code-quality",
  "guardrails",
  "figures",
  "github",
  "interaction",
  "mermaid",
  "planning",
  "snapcompact",
  "terminal",
  "vcs",
  "web-search",
].join("\n");

const REGISTRY_HEAD = [
  "const SETUP: PluginSetup[] = [",
  "  corePlugin,",
  "  codeQualityPlugin,",
  "  guardrailsPlugin,",
  "  figuresPlugin,",
  "  githubPlugin,",
  "  interactionPlugin,",
  "  mermaidPlugin,",
  "  planningPlugin,",
  "  snapcompactPlugin,",
  "  terminalPlugin,",
  "  vcsPlugin,",
  "  webSearchPlugin,",
  "];",
].join("\n");

export const PLUGIN_LIST_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-plugins",
    "what is this build actually made of? I want the list with what each one contributes, and how I take one away",
    0,
  ),
  ran("c-ls-plugins", "bash", { command: "ls src/plugins" }, PLUGIN_FOLDERS, 0),
  ran(
    "c-read-registry",
    "read",
    { path: "src/plugins/registry.ts" },
    REGISTRY_HEAD,
    1,
  ),
  {
    ...answer(
      "a-plugins",
      "Twelve plugins, and the panel under CTRL+SHIFT+A says what each one registered — those figures come from the host watching the registrations happen, so the list cannot drift from the build. core is the window itself: 10 panels, 9 commands, 1 log surface. The tools the model sees: vcs 10, github 9, code-quality 6, guardrails 3, figures 2, and one each for interaction, mermaid, planning and web-search. Two of them are not tools at all: terminal is 1 panel and 1 command with no tool behind it, because a shell you type into is not something the agent reaches sideways, and snapcompact is 1 extension. Guardrails is the only one that brings all four: 3 tools, 1 panel, 1 command, 1 extension and the block it paints over a stopped call. To take one away: switch its row, or /plugins, and it is gone from the next start — its tools, panel, keybinding and command. core is the one row the panel refuses to switch off, and it is 12 plugins and 12 armed right now.",
    ),
    usage: usage(11_420, 610, 0, 1, 2),
  },
];
