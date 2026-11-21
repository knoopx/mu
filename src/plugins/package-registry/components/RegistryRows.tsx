import { errorLineOf } from "../../core/lib/agent/toolPreview";
import { figureErrorOf, searchScopeOf } from "../../core/lib/agent/recordView";
import { toolReaderOf } from "../../core/components/ToolReaderRows";
import {
  NPM_FETCH_TOOL,
  NPM_SEARCH_TOOL,
  PYPI_FETCH_TOOL,
  PYPI_SEARCH_TOOL,
} from "../constants";
import {
  isRegistryCommand,
  detailLineOf,
  registryChipsOf,
  registryRowsOf,
  registrySectionsOf,
  registryViewOf,
  type RegistryToolView,
} from "../lib/view";

export { isRegistryCommand };

function scopeOf(_tool: string, view: RegistryToolView): string {
  if (view.status === "failed")
    return errorLineOf(figureErrorOf(view.search, view.detail));
  if (view.search !== null) return searchScopeOf(view.search, "package");
  return detailLineOf(view.detail?.detail ?? null);
}

export const REGISTRY_ROWS = toolReaderOf<RegistryToolView>({
  viewOf: (item) =>
    registryViewOf(item.name, item.args, item.details, item.status),

  running: {
    [NPM_SEARCH_TOOL]: "searching npm",
    [NPM_FETCH_TOOL]: "reading the npm record",
    [PYPI_SEARCH_TOOL]: "searching PyPI",
    [PYPI_FETCH_TOOL]: "reading the PyPI record",
  },
  runningDefault: "reading a package registry",
  empty: {
    [NPM_SEARCH_TOOL]: "no npm package matched",
    [PYPI_SEARCH_TOOL]: "no PyPI project matched",
    [NPM_FETCH_TOOL]: "no such npm package",
    [PYPI_FETCH_TOOL]: "no such PyPI project",
  },
  emptyDefault: "nothing matched",

  scopeOf,
  rowsOf: (view) => (view.search === null ? [] : registryRowsOf(view)),
  sectionsOf: registrySectionsOf,
  chipsOf: registryChipsOf,
  errorOf: (view) => view.search?.error ?? view.detail?.error ?? "",
  failure: "the registry read failed",
});
