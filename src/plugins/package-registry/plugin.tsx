import { definePlugin } from "../core/lib/plugin/manifest";
import { isRegistryTool, REGISTRY_ROWS } from "./components/RegistryRows";
import { npmFetchTool } from "./tools/npmFetch";
import { npmSearchPackagesTool } from "./tools/npmSearchPackages";
import { pypiFetchTool } from "./tools/pypiFetch";
import { pypiSearchPackagesTool } from "./tools/pypiSearchPackages";

export const packageRegistryPlugin = definePlugin(
  "package-registry",
  {
    title: "Package registry",
    summary: "Reads an npm or PyPI package for licence and dependencies.",
    icon: "package",
    category: "project",
  },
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
