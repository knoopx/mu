import { createPluginHost } from "./core/lib/plugin/host";
import type { PluginRegistration } from "./core/lib/plugin/manifest";
import { pluginArming } from "./core/lib/plugin/store";
import { browserPlugin } from "./browser/plugin";
import { codeQualityPlugin } from "./code-quality/plugin";
import { corePlugin } from "./core/plugin";
import { duckdbPlugin } from "./duckdb/plugin";
import { figuresPlugin } from "./figures/plugin";
import { githubPlugin } from "./github/plugin";
import { guardrailsPlugin } from "./guardrails/plugin";
import { interactionPlugin } from "./interaction/plugin";
import { huggingFacePlugin } from "./huggingface/plugin";
import { lensesPlugin } from "./lenses/plugin";
import { markdownPlugin } from "./markdown/plugin";
import { packageRegistryPlugin } from "./package-registry/plugin";
import { planningPlugin } from "./planning/plugin";
import { projectsPlugin } from "./projects/plugin";
import { refactorPlugin } from "./refactor/plugin";
import { promptsPlugin } from "./prompts/plugin";
import { memoryPlugin } from "./memory/plugin";
import { typescriptPlugin } from "./typescript/plugin";
import { snapcompactPlugin } from "./snapcompact/plugin";
import { symbolsPlugin } from "./symbols/plugin";
import { shellPlugin } from "./shell/plugin";
import { skillsPlugin } from "./skills/plugin";
import { todoPlugin } from "./todo/plugin";
import { toolsetsPlugin } from "./toolsets/plugin";
import { vcsPlugin } from "./vcs/plugin";
import { webFetchPlugin } from "./web-fetch/plugin";
import { webSearchPlugin } from "./web-search/plugin";

export const PLUGINS: PluginRegistration[] = [
  corePlugin,

  lensesPlugin,

  toolsetsPlugin,

  skillsPlugin,

  planningPlugin,
  interactionPlugin,
  webSearchPlugin,
  webFetchPlugin,
  packageRegistryPlugin,
  huggingFacePlugin,
  githubPlugin,
  guardrailsPlugin,
  vcsPlugin,

  browserPlugin,
  codeQualityPlugin,
  symbolsPlugin,
  refactorPlugin,
  duckdbPlugin,

  markdownPlugin,

  figuresPlugin,

  projectsPlugin,

  promptsPlugin,
  typescriptPlugin,

  memoryPlugin,
  snapcompactPlugin,
  shellPlugin,
  todoPlugin,
];

export const HOST = createPluginHost(PLUGINS, {
  disarmed: pluginArming.disabledNames(),
});
