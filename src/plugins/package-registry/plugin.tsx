import { definePlugin } from "../core/lib/plugin/manifest";
import { PACKAGE_REGISTRY_IDENTITY } from "./identity";
import { isRegistryTool, REGISTRY_ROWS } from "./components/RegistryRows";
import { npmFetchTool } from "./tools/npmFetch";
import { npmSearchPackagesTool } from "./tools/npmSearchPackages";
import { pypiFetchTool } from "./tools/pypiFetch";
import { pypiSearchPackagesTool } from "./tools/pypiSearchPackages";

export const packageRegistryPlugin = definePlugin(
  "package-registry",
  PACKAGE_REGISTRY_IDENTITY,
  (app) => {
    app.tools.register(
      npmSearchPackagesTool,
      npmFetchTool,
      pypiSearchPackagesTool,
      pypiFetchTool,
    );

    app.log.rows({ key: "registry", owns: isRegistryTool, ...REGISTRY_ROWS });
  },
);
