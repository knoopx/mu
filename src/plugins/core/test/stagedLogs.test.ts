import { describe } from "bun:test";
import { checkStagedLogs } from "../../../../test/stagedLogs";
import { AGENT_JOB_ITEMS } from "./fixtures/agent-jobs";
import { CODEMODE_ITEMS } from "./fixtures/codemode-run";
import { COMPOSER_DRAFT_ITEMS } from "./fixtures/composer-ring";
import { DOCUMENT_ITEMS } from "./fixtures/documents";
import { HISTORY_ITEMS } from "./fixtures/history-tree";
import { ACCENT_ITEMS } from "./fixtures/looks-accent";
import { THEME_ITEMS } from "./fixtures/looks-rules";
import {
  MODEL_PICK_ITEMS,
  THINKING_LEVEL_ITEMS,
} from "./fixtures/model-choice";
import { PATH_PICK_ITEMS } from "./fixtures/path-complete";
import { SESSION_ITEMS } from "./fixtures/photo-strip";
import { PICTURE_VIEW_ITEMS } from "./fixtures/picture-view";
import { PLUGIN_LIST_ITEMS } from "./fixtures/plugin-list";
import { PROMPT_SEARCH_ITEMS } from "./fixtures/prompt-search";
import { SESSION_PICK_ITEMS } from "./fixtures/session-name";

describe("the logs core stages", () => {
  checkStagedLogs([
    { name: "agent jobs", items: AGENT_JOB_ITEMS },
    { name: "codemode run", items: CODEMODE_ITEMS },
    { name: "composer ring", items: COMPOSER_DRAFT_ITEMS },
    { name: "documents", items: DOCUMENT_ITEMS },
    { name: "history tree", items: HISTORY_ITEMS },
    { name: "accent picker", items: ACCENT_ITEMS },
    { name: "theme picker", items: THEME_ITEMS },
    { name: "model picker", items: MODEL_PICK_ITEMS },
    { name: "thinking picker", items: THINKING_LEVEL_ITEMS },
    { name: "path completion", items: PATH_PICK_ITEMS },
    { name: "photo strip", items: SESSION_ITEMS },
    { name: "picture view", items: PICTURE_VIEW_ITEMS },
    { name: "plugin list", items: PLUGIN_LIST_ITEMS },
    { name: "prompt search", items: PROMPT_SEARCH_ITEMS },
    { name: "session picker", items: SESSION_PICK_ITEMS },
  ]);
});
