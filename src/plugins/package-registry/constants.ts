import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const NPM_SEARCH_TOOL = "npm-search-packages";
export const NPM_FETCH_TOOL = "npm-fetch";
export const PYPI_SEARCH_TOOL = "pypi-search-packages";
export const PYPI_FETCH_TOOL = "pypi-fetch";

export const REGISTRY_TOOLS: readonly string[] = [
  NPM_SEARCH_TOOL,
  NPM_FETCH_TOOL,
  PYPI_SEARCH_TOOL,
  PYPI_FETCH_TOOL,
];

export const NPM_REGISTRY_ROOT = "https://registry.npmjs.org";
export const PYPI_ROOT = "https://pypi.org";

export const CACHE_NAMESPACE = "mu-package-registry";
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const REQUEST_TIMEOUT_MS = 30_000;

export const DEFAULT_SEARCH_LIMIT = 10;
export const MAX_SEARCH_LIMIT = 25;

export const MAX_ROWS_DRAWN = 12;

export const MAX_README_CHARS = 1400;

export const MAX_DEPENDENCY_ROWS = 15;
export const MAX_VERSION_ROWS = 10;
export const MAX_CLASSIFIER_ROWS = 10;
export const MAX_KEYWORD_ROWS = 10;
export const MAX_RELEASE_ROWS = 6;

export const MAX_NAME_CHARS = 100;

export const PACKAGE_REGISTRIES_TOOLSET: ToolsetRef = {
  name: "package-registries",
  summary:
    "Choose a dependency from its npm or PyPI record, with licence, dependencies, releases and downloads",
};
