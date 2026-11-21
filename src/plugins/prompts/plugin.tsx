import { definePlugin } from "../core/lib/plugin/manifest";
import { PROMPTS_IDENTITY } from "./identity";
import { bannerPromptsBlock } from "./components/BannerBlocks";
import { PROMPTS_PLUGIN } from "./constants";
import { templateCommandsOf } from "./lib/command";
import { muPromptsExtension } from "./lib/extension";

export const promptsPlugin = definePlugin(
  PROMPTS_PLUGIN,
  PROMPTS_IDENTITY,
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
