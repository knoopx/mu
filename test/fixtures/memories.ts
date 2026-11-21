import { vi } from "vitest";
import {
  builtinConceptsOf,
  builtinOf,
  isBuiltinPage,
  refusalOf,
} from "../../src/plugins/memory/lib/builtin";
import {
  filterConcepts,
  sortConcepts,
} from "../../src/plugins/memory/lib/search";
import type { MemoryPage } from "../../src/plugins/core/lib/plugin/host";
import type {
  ConceptPage,
  WriteOutcome,
} from "../../src/plugins/memory/lib/store";
import type {
  Concept,
  MemoryKind,
  MemoryLink,
  MemoryRevision,
  MemoryScope,
  MemorySnapshot,
  MemoryState,
  MemoryVersion,
  ReadScope,
} from "../../src/plugins/memory/types";

export interface SceneWrite {
  action: MemoryVersion["action"];

  reason: string;

  agoSec: number;
}

export interface SceneRecord {
  name: string;

  summary: string;
  details: string;

  reason: string;

  kind?: MemoryKind;
  scope?: MemoryScope;
  tags?: string[];
  links?: MemoryLink[];
  importance?: number;

  readAgoSec: number;

  writes: SceneWrite[];
}

export const MEMORY_PANEL_RECORDS: SceneRecord[] = [
  {
    name: "run-book",
    kind: "procedure",
    summary: "how this repository is run",
    details: "bun run dev, and the port it takes.",
    reason: "every window re-derives it",
    readAgoSec: 0,
    writes: [
      {
        action: "create",
        reason: "every window re-derives it",
        agoSec: 20,
      },
      {
        action: "update",
        reason: "the port moved off 8080",
        agoSec: 6,
      },
    ],
  },
  {
    name: "deploy-freeze",
    kind: "procedure",
    summary: "the freeze that goes up before a tag",
    details: "cut the tag, then freeze, then ship.",
    reason: "it bit us twice",
    tags: ["release"],
    links: [{ to: "run-book", rel: "relates" }],
    readAgoSec: 3,
    writes: [
      {
        action: "create",
        reason: "it bit us twice",
        agoSec: 4,
      },
      {
        action: "update",
        reason: "the panel restated it",
        agoSec: 1,
      },
    ],
  },
];

// The README's memories screen shows a shelf a project has actually built up:
// kinds that differ, some you stood behind, some nobody confirmed, some that
// follow you between folders, and pages that name each other.
export const MEMORY_SHOWCASE_RECORDS: SceneRecord[] = [
  {
    name: "run-book",
    kind: "procedure",
    summary: "how this repository is run, and the port it takes",
    details:
      "bun run dev starts the window on :3000; bun test runs the screens.",
    reason: "every window re-derives it",
    tags: ["dev", "ports"],
    links: [{ to: "deploy-freeze", rel: "relates" }],
    readAgoSec: 120,
    writes: [
      {
        action: "create",
        reason: "every window re-derives it",
        agoSec: 40,
      },
      {
        action: "update",
        reason: "the port moved off 8080",
        agoSec: 8,
      },
    ],
  },
  {
    name: "deploy-freeze",
    kind: "procedure",
    summary: "the freeze that goes up before a tag",
    details:
      "cut the tag, then freeze, then ship. A tag before the freeze shipped a broken build.",
    reason: "it bit us twice",
    tags: ["release"],
    links: [{ to: "run-book", rel: "relates" }],
    readAgoSec: 60,
    writes: [
      { action: "create", reason: "it bit us twice", agoSec: 9 },
      {
        action: "update",
        reason: "the panel restated it",
        agoSec: 5,
      },
    ],
  },
  {
    name: "panel-row-budget",
    kind: "fact",
    summary: "a panel is charged for the slots it draws, once",
    details:
      "panelChromeHeight owns the arithmetic; a second padding number in a panel is a bug.",
    reason: "twelve panels were drawing over their hint bar",
    tags: ["panels", "layout"],
    links: [{ to: "run-book", rel: "relates" }],
    readAgoSec: 240,
    writes: [
      {
        action: "create",
        reason: "twelve panels were drawing over their hint bar",
        agoSec: 14,
      },
    ],
  },
  {
    name: "no-temp-files",
    kind: "preference",
    summary:
      "your rule: no probes, no scripts, no scratch files in the project",
    details:
      "edit the code and the tests that are already there; the framework already allows what is needed.",
    reason: "said twice in one week",
    scope: "global",
    tags: ["workflow", "repo-hygiene"],
    readAgoSec: 30,
    writes: [
      {
        action: "create",
        reason: "said twice in one week",
        agoSec: 11,
      },
      {
        action: "update",
        reason: "the panel restated it",
        agoSec: 10,
      },
    ],
  },
  {
    name: "plain-english-docs",
    kind: "preference",
    summary: "prose in active present tense, with a named doer",
    details:
      "no passives, no inverted clauses, no lists where a sentence says it better.",
    reason: "the README reads as instructions otherwise",
    scope: "global",
    tags: ["writing"],
    readAgoSec: 90,
    writes: [
      {
        action: "create",
        reason: "the README reads as instructions otherwise",
        agoSec: 16,
      },
      {
        action: "update",
        reason: "the panel restated it",
        agoSec: 15,
      },
    ],
  },
  {
    name: "jj-not-git",
    kind: "fact",
    summary: "this repository is a jujutsu working copy",
    details:
      "the guardrail refuses git status; read the stack with the vcs tools.",
    reason: "a git command was refused twice",
    tags: ["vcs"],
    readAgoSec: 15,
    writes: [
      {
        action: "create",
        reason: "a git command was refused twice",
        agoSec: 6,
      },
    ],
  },
  {
    name: "screens-are-fixtures",
    kind: "procedure",
    summary: "every README picture is drawn by a test from written fixtures",
    details:
      "test/ui/screens.test.tsx drives one screen per shot; the test refuses an empty frame and a repeated picture.",
    reason: "a shot once showed a panel with nothing in it",
    tags: ["tests", "docs"],
    links: [{ to: "panel-row-budget", rel: "relates" }],
    readAgoSec: 5,
    writes: [
      {
        action: "create",
        reason: "a shot once showed a panel with nothing in it",
        agoSec: 3,
      },
      {
        action: "update",
        reason: "the shot now refuses its own empty state",
        agoSec: 1,
      },
    ],
  },
  {
    name: "colour-from-theme",
    kind: "decision",
    summary: "never read a colour off a component; ask the theme",
    details:
      "a panel that hard-codes an accent stops following the accent picker.",
    reason: "the accent picker once showed nine identical swatches",
    tags: ["theme"],
    readAgoSec: 300,
    writes: [
      {
        action: "create",
        reason: "the accent picker once showed nine identical swatches",
        agoSec: 22,
      },
    ],
  },
  {
    name: "pane-belongs-to-window",
    kind: "fact",
    summary: "one window is one working folder, and its pane with it",
    details:
      "a new window brings its own conversation, pane, database and memory.",
    reason: "asked in review twice",
    readAgoSec: 420,
    writes: [
      {
        action: "create",
        reason: "asked in review twice",
        agoSec: 30,
      },
      {
        action: "update",
        reason: "the panel restated it",
        agoSec: 28,
      },
    ],
  },
  {
    name: "gpuix-test-renderer",
    kind: "procedure",
    summary: "a screen is driven from the test renderer, not a real window",
    details:
      "stage() mounts the app against the test renderer; frame() settles, then takes the picture.",
    reason: "the screens cannot run against a live compositor",
    tags: ["tests", "gpuix"],
    readAgoSec: 180,
    writes: [
      {
        action: "create",
        reason: "the screens cannot run against a live compositor",
        agoSec: 26,
      },
    ],
  },
];

interface PastRow {
  name: string;
  version: MemoryVersion;
  snapshot: MemorySnapshot | null;
}

const NO_STATE: MemoryState = {
  concepts: [],
  loadedAt: 0,
  error: "",
  refused: 0,
  db: "the stubbed memory store",
  projectId: "",
  loaded: false,
};

// The stub answers the panel and the screens the way the real store answers a
// window: the records the scene holds, plus the built-in pages, which arrive
// from the plugin host and are read but never written.
class StubMemoryStore {
  private concepts: Concept[] = [];
  private past: PastRow[] = [];
  private state: MemoryState = NO_STATE;
  private session = "";

  // The built-in pages arrive from the plugin host, exactly as they do for the
  // real store, so a scene sees the pages its own plugins register.
  private sources: () => MemoryPage[] = () => [];

  private readonly projectId = process.cwd();

  setSources(sources: () => MemoryPage[]): void {
    this.sources = sources;
    if (this.state.loaded) this.reload();
  }

  private pages(): Concept[] {
    return builtinConceptsOf(this.sources());
  }

  holdRows(records: readonly SceneRecord[]): void {
    const now = Date.now();
    const built: Concept[] = [];
    const past: PastRow[] = [];
    for (const record of records) {
      const scope: MemoryScope = record.scope ?? "project";
      const createdAt = now - (record.writes[0]?.agoSec ?? 0) * 1_000;
      const last = record.writes.at(-1) ?? {
        action: "create" as const,
        reason: record.reason,
        agoSec: 0,
      };
      const concept: Concept = {
        name: record.name,
        kind: record.kind ?? "fact",
        scope,
        projectId: scope === "project" ? this.projectId : null,
        summary: record.summary,
        details: record.details,
        tags: record.tags ?? [],
        attributes: [],
        links: record.links ?? [],
        importance: record.importance ?? 50,
        version: record.writes.length,
        createdAt,
        updatedAt: now - last.agoSec * 1_000,
        accessedAt: now - record.readAgoSec * 1_000,
        accessCount: 0,
        sessionId: "",
        writeReason: last.reason,
      };
      built.push(concept);
      record.writes.forEach((write, index) => {
        const version = index + 1;
        past.push({
          name: concept.name,
          version: {
            version,
            action: write.action,
            at: now - write.agoSec * 1_000,
            reason: write.reason,
            sessionId: "",
            summary: concept.summary,
          },

          snapshot: snapshotOf(concept),
        });
      });
    }
    this.concepts = built;
    this.past = past;
    this.reload();
  }

  reload(): MemoryState {
    this.state = {
      concepts: sortConcepts([...this.pages(), ...this.concepts]),
      loadedAt: Date.now(),
      error: "",
      refused: 0,
      db: "the stubbed memory store",
      projectId: this.projectId,
      loaded: true,
    };
    return this.state;
  }

  ensureLoaded(): MemoryState {
    return this.state.loaded ? this.state : this.reload();
  }

  get current(): MemoryState {
    return this.state;
  }

  list(scope: ReadScope = "all", limit = 100): ConceptPage {
    this.ensureLoaded();
    const held = this.visible(scope);
    return {
      concepts: sortConcepts(held).slice(0, limit),
      total: held.length,
      refused: 0,
    };
  }

  search(query: string, scope: ReadScope = "all", limit = 20): ConceptPage {
    const hits = filterConcepts(this.visible(scope), query).hits;
    return {
      concepts: hits.slice(0, limit).map((hit) => hit.concept),
      total: hits.length,
      refused: 0,
    };
  }

  get(name: string, scope: ReadScope = "all", touch = true): Concept | null {
    const found = this.find(name, scope);
    if (found === null) return null;
    if (touch) found.accessedAt = Date.now();
    return found;
  }

  revisions(name: string, limit = 100): MemoryRevision[] {
    return this.pastRows(name, limit).map((row) => ({
      ...row.version,
      snapshot: row.snapshot,
    }));
  }

  history(name: string, limit = 20): MemoryVersion[] {
    return this.pastRows(name, limit).map((row) => row.version);
  }

  counts(): { held: number; links: number; builtin: number; written: number } {
    const held = this.every();
    const builtin = held.filter((concept) => isBuiltinPage(concept)).length;
    return {
      held: held.length,
      links: held.reduce((sum, concept) => sum + concept.links.length, 0),
      builtin,
      written: held.length - builtin,
    };
  }

  forget(
    name: string,
    expectedVersion: number | undefined,
    reason: string,
  ): WriteOutcome {
    const found = this.find(name, "all");
    if (found !== null && isBuiltinPage(found))
      return {
        status: "rejected",
        concept: found,
        error: refusalOf(found.name, builtinOf(found)),
      };
    if (found === null)
      return {
        status: "not-found",
        concept: null,
        error: `no concept named "${name}" is stored in this project's or the user's records`,
      };
    if (expectedVersion !== undefined && expectedVersion !== found.version)
      return {
        status: "conflict",
        concept: found,
        error: `"${found.name}" changed while this write was being made`,
      };
    const gone: Concept = {
      ...found,
      version: found.version + 1,
      updatedAt: Date.now(),
      writeReason: reason,
    };
    this.stamp(found.name);
    this.commitVersion(gone, "forget", reason);
    return { status: "ok", concept: gone, error: "" };
  }

  noteSession(id: string): void {
    this.session = id;
  }

  get sessionId(): string {
    return this.session;
  }

  get paths(): string {
    return "the stubbed memory store";
  }

  get project(): string {
    return this.projectId;
  }

  get reachable(): boolean {
    return true;
  }

  // Every read sees the built-in pages beside the records the scene holds: a
  // page stands in no folder, so it answers every ask but a project-only one.
  private every(): Concept[] {
    return [...this.pages(), ...this.concepts];
  }

  private visible(scope: ReadScope): Concept[] {
    return this.every().filter((concept) => {
      if (scope === "all") return true;
      if (scope === "global") return concept.scope === "global";
      return (
        concept.scope === "project" && concept.projectId === this.projectId
      );
    });
  }

  private find(name: string, scope: ReadScope): Concept | null {
    const asked = name.trim();
    if (asked === "") return null;
    return (
      this.visible(scope).find((concept) => concept.name === asked) ?? null
    );
  }

  private pastRows(name: string, limit: number): PastRow[] {
    const asked = name.trim();
    if (asked === "") return [];
    return this.past
      .filter((row) => row.name === name)
      .sort((left, right) => right.version.version - left.version.version)
      .slice(0, limit);
  }

  private commitVersion(
    concept: Concept,
    action: MemoryVersion["action"],
    reason: string,
  ): void {
    this.past.push({
      name: concept.name,
      version: {
        version: concept.version,
        action,
        at: concept.updatedAt,
        reason,
        sessionId: this.session,
        summary: concept.summary,
      },
      snapshot: snapshotOf(concept),
    });
    this.reload();
  }

  private stamp(name: string): void {
    this.concepts = this.concepts.filter((concept) => concept.name !== name);
    this.reload();
  }
}

function snapshotOf(concept: Concept): MemorySnapshot {
  const { accessedAt: _read, accessCount: _reads, ...rest } = concept;
  return rest;
}

export const memoryStub = new StubMemoryStore();

export function holdMemoryRows(
  records: readonly SceneRecord[] = MEMORY_PANEL_RECORDS,
): void {
  memoryStub.holdRows(records);
}
