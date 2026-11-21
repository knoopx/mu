import { definePlugin } from "../core/lib/plugin/manifest";
import { bannerPromptsBlock } from "./components/BannerBlocks";
import { PROMPTS_ICON, PROMPTS_PLUGIN } from "./constants";
import { templateCommandsOf } from "./lib/command";
import { muPromptsExtension } from "./lib/extension";

export const promptsPlugin = definePlugin(
  PROMPTS_PLUGIN,
  {
    title: "Prompts",
    summary: "Turns the folder's prompt files into commands and banner pills.",
    icon: PROMPTS_ICON,
    category: "project",
  },
  (app) => {
    app.banner.register(bannerPromptsBlock);

    // pi never looks in mu's own prompt folder, so the session is told where it stands.
    app.extensions.register(muPromptsExtension());

    for (const command of templateCommandsOf(
      process.cwd(),
      app.composer.names(),
    ))
      app.composer.command(command);
  },
);
