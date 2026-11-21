import { describe, expect, test } from "bun:test";
import { logIdentity, type StagedLog } from "./stagedLogs";

import { AGENT_JOB_ITEMS } from "../src/plugins/core/test/fixtures/agent-jobs";
import { CODEMODE_ITEMS } from "../src/plugins/core/test/fixtures/codemode-run";
import { COMPOSER_DRAFT_ITEMS } from "../src/plugins/core/test/fixtures/composer-ring";
import { DOCUMENT_ITEMS } from "../src/plugins/core/test/fixtures/documents";
import { HISTORY_ITEMS } from "../src/plugins/core/test/fixtures/history-tree";
import { ACCENT_ITEMS } from "../src/plugins/core/test/fixtures/looks-accent";
import { THEME_ITEMS } from "../src/plugins/core/test/fixtures/looks-rules";
import {
  MODEL_PICK_ITEMS,
  THINKING_LEVEL_ITEMS,
} from "../src/plugins/core/test/fixtures/model-choice";
import { PATH_PICK_ITEMS } from "../src/plugins/core/test/fixtures/path-complete";
import { SESSION_ITEMS } from "../src/plugins/core/test/fixtures/photo-strip";
import { PICTURE_VIEW_ITEMS } from "../src/plugins/core/test/fixtures/picture-view";
import { PLUGIN_LIST_ITEMS } from "../src/plugins/core/test/fixtures/plugin-list";
import { PROMPT_SEARCH_ITEMS } from "../src/plugins/core/test/fixtures/prompt-search";
import { SESSION_PICK_ITEMS } from "../src/plugins/core/test/fixtures/session-name";
import { FILE_TIDY_ITEMS } from "../src/plugins/code-quality/test/fixtures/file-tidy";
import { SQL_LAB_ITEMS } from "../src/plugins/duckdb/test/fixtures/sql-lab";
import { ASK_FORK_ITEMS } from "../src/plugins/interaction/test/fixtures/ask-fork";
import { COMMAND_LENSES_ITEMS } from "../src/plugins/lenses/test/fixtures/command-lenses";
import { MARKDOWN_PAGE_ITEMS } from "../src/plugins/markdown/test/fixtures/markdown-page";
import { PROJECT_SWITCH_ITEMS } from "../src/plugins/projects/test/fixtures/project-switch";
import { SNAPCOMPACT_ITEMS } from "../src/plugins/snapcompact/test/fixtures/snapcompact";
import { SYMBOL_JUMP_ITEMS } from "../src/plugins/symbols/test/fixtures/symbol-jump";
import { TYPESCRIPT_ITEMS } from "../src/plugins/typescript/test/fixtures/checked-write";
import {
  CHANGE_STACK_ITEMS,
  OPLOG_ITEMS,
} from "../src/plugins/vcs/test/fixtures/change-stack";
import { PAGE_READ_ITEMS } from "../src/plugins/web-fetch/test/fixtures/page-read";
import { SEARCH_WASM_ITEMS } from "../src/plugins/web-search/test/fixtures/web-search";

const LOGS: StagedLog[] = [
  { name: "core · agent jobs", items: AGENT_JOB_ITEMS },
  { name: "core · codemode run", items: CODEMODE_ITEMS },
  { name: "core · composer ring", items: COMPOSER_DRAFT_ITEMS },
  { name: "core · documents", items: DOCUMENT_ITEMS },
  { name: "core · history tree", items: HISTORY_ITEMS },
  { name: "core · accent picker", items: ACCENT_ITEMS },
  { name: "core · theme picker", items: THEME_ITEMS },
  { name: "core · model picker", items: MODEL_PICK_ITEMS },
  { name: "core · thinking picker", items: THINKING_LEVEL_ITEMS },
  { name: "core · path completion", items: PATH_PICK_ITEMS },
  { name: "core · photo strip", items: SESSION_ITEMS },
  { name: "core · picture view", items: PICTURE_VIEW_ITEMS },
  { name: "core · plugin list", items: PLUGIN_LIST_ITEMS },
  { name: "core · prompt search", items: PROMPT_SEARCH_ITEMS },
  { name: "core · session picker", items: SESSION_PICK_ITEMS },
  { name: "code-quality · file tidy", items: FILE_TIDY_ITEMS },
  { name: "duckdb · sql lab", items: SQL_LAB_ITEMS },
  { name: "interaction · ask fork", items: ASK_FORK_ITEMS },
  { name: "lenses · command lenses", items: COMMAND_LENSES_ITEMS },
  { name: "markdown · markdown page", items: MARKDOWN_PAGE_ITEMS },
  { name: "projects · project switch", items: PROJECT_SWITCH_ITEMS },
  { name: "snapcompact · snapcompact", items: SNAPCOMPACT_ITEMS },
  { name: "symbols · symbol jump", items: SYMBOL_JUMP_ITEMS },
  { name: "typescript · checked write", items: TYPESCRIPT_ITEMS },
  { name: "vcs · change stack", items: CHANGE_STACK_ITEMS },
  { name: "vcs · op log", items: OPLOG_ITEMS },
  { name: "web-fetch · page read", items: PAGE_READ_ITEMS },
  { name: "web-search · web search", items: SEARCH_WASM_ITEMS },
];

describe("the staged logs taken together", () => {
  test("there are logs enough to cover the app's surfaces", () => {
    expect(LOGS.length).toBeGreaterThanOrEqual(20);
  });

  test("no plugin's log repeats another plugin's, or the question that opens it", () => {
    const owners = new Map<string, string>();
    const repeated: string[] = [];
    for (const log of LOGS)
      for (const key of logIdentity(log)) {
        if (key === "") continue;
        const other = owners.get(key);
        if (other !== undefined) repeated.push(`${log.name} repeats ${other}`);
        else owners.set(key, log.name);
      }
    expect(repeated).toEqual([]);
  });

  test("every log is named for the plugin that owns it", () => {
    const unnamed = LOGS.filter((log) => !log.name.includes(" · "));
    expect(unnamed.map((log) => log.name)).toEqual([]);
  });
});
