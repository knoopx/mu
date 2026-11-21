import { errorLineOf } from "../../core/lib/agent/toolPreview";
import { figureErrorOf, searchScopeOf } from "../../core/lib/agent/recordView";
import { toolReaderOf } from "../../core/components/ToolReaderRows";
import { HF_FETCH_TOOL, HF_SEARCH_TOOL } from "../constants";
import {
  isHubCommand,
  detailLineOf,
  hubChipsOf,
  hubRowsOf,
  hubSectionsOf,
  hubViewOf,
  type HubToolView,
} from "../lib/view";

export { isHubCommand };

function scopeOf(_tool: string, view: HubToolView): string {
  if (view.status === "failed")
    return errorLineOf(figureErrorOf(view.search, view.detail));
  if (view.search !== null) return searchScopeOf(view.search, "model");
  return detailLineOf(view.detail?.detail ?? null);
}

export const HUB_ROWS = toolReaderOf<HubToolView>({
  viewOf: (item) => hubViewOf(item.name, item.args, item.details, item.status),

  running: {
    [HF_SEARCH_TOOL]: "searching the hub",
    [HF_FETCH_TOOL]: "reading the model record",
  },
  runningDefault: "reading the model hub",
  empty: {
    [HF_SEARCH_TOOL]: "no model matched",
    [HF_FETCH_TOOL]: "no such model",
  },
  emptyDefault: "nothing matched",

  scopeOf,
  rowsOf: hubRowsOf,
  sectionsOf: hubSectionsOf,
  chipsOf: hubChipsOf,
  errorOf: (view) => view.search?.error ?? view.detail?.error ?? "",
  failure: "the hub read failed",
});
