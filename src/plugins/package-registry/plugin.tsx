import { definePlugin } from "../core/lib/plugin/manifest";
import { PACKAGE_REGISTRY_IDENTITY } from "./identity";
import { isRegistryCommand, REGISTRY_ROWS } from "./components/RegistryRows";
import { npmFetchCommand } from "./tools/npmFetch";
import { npmSearchPackagesCommand } from "./tools/npmSearchPackages";
import { pypiFetchCommand } from "./tools/pypiFetch";
import { pypiSearchPackagesCommand } from "./tools/pypiSearchPackages";

export const packageRegistryPlugin = definePlugin(
  "package-registry",
  PACKAGE_REGISTRY_IDENTITY,
  (app) => {
    app.commands.register(
      npmSearchPackagesCommand,
      npmFetchCommand,
      pypiSearchPackagesCommand,
      pypiFetchCommand,
    );

    app.log.rows({ key: "registry", owns: isRegistryCommand, ...REGISTRY_ROWS });
  },
);
