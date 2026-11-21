import { definePlugin } from "../core/lib/plugin/manifest";
import { TYPESCRIPT_IDENTITY } from "./identity";
import { scriptCommandsOf } from "./lib/command";
import { prettierFormatter } from "./lib/prettier";
import { tscLinter } from "./lib/tsc";
import { jsTestProviders } from "./lib/run/runs";

export const typescriptPlugin = definePlugin(
  "typescript",
  TYPESCRIPT_IDENTITY,
  (app) => {
    app.checks.registerFormatter(prettierFormatter);
    app.checks.registerLinter(tscLinter);

    for (const command of scriptCommandsOf(process.cwd()))
      app.composer.command(command);

    app.testing.register(...jsTestProviders);
  },
);
