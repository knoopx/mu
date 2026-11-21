import type {
  PromptTemplate,
  SessionTreeNode,
} from "@earendil-works/pi-coding-agent";
import type {
  ChatSession,
  ChatSessionMeta,
  TreeNavigation,
  TreeSnapshot,
} from "../src/plugins/core/lib/session/chatSession";
import type {
  SessionList,
  SessionListRow,
  SessionPreviewData,
} from "../src/plugins/core/lib/session/sessionList";
import type {
  AgentSnapshot,
  SessionDeleteResult,
  ThinkingLevel,
} from "../src/plugins/core/lib/agent/agentService";
import type { TranscriptItem } from "../src/plugins/core/lib/agent/transcriptState";
import type { StoppedRun } from "../src/plugins/core/lib/agent/runState";
import type { ComposerPanelRow } from "../src/plugins/core/components/composer/Composer";
import type { PromptImages } from "../src/plugins/core/components/composer/attachments";
import type {
  PromptDelivery,
  WaitingMessages,
} from "../src/plugins/core/lib/session/sessionCommands";

export interface StubSessionOptions {
  items?: TranscriptItem[];
  streaming?: boolean;

  waiting?: WaitingMessages;

  stoppedRun?: StoppedRun;
  meta?: ChatSessionMeta;
  snapshot?: Partial<AgentSnapshot>;
  sessionName?: string;
  sessionFile?: string;
  modelRows?: ComposerPanelRow[];
  thinkingRows?: ComposerPanelRow[];
  promptTemplates?: readonly PromptTemplate[];
  tree?: { tree: SessionTreeNode[]; leafId: string | null };
  startTs?: number;

  /** The output a stub command line writes while it runs. */
  bashPieces?: string[];

  /** The answer a stub command line comes back with. */
  bashAnswer?: string;
}

const META: ChatSessionMeta = {
  model: "openrouter/anthropic/claude-sonnet-4.5",
  thinking: "xhigh",
  contextUsed: 62_700,
  contextTotal: 200_000,
};

const EMPTY_SNAPSHOT: AgentSnapshot = {
  model: META.model,
  thinking: META.thinking as ThinkingLevel,
  tokensIn: 128_400,
  tokensOut: 9_600,
  cost: 1.42,
  contextUsed: META.contextUsed,
  contextTotal: META.contextTotal,
  contextPercent: 31,
  contextReserve: 16_384,
};

export function stubChatSession(options: StubSessionOptions = {}): {
  session: ChatSession;
  sent: string[];

  deliveries: (PromptDelivery | undefined)[];

  cleared: WaitingMessages[];

  resumed: string[];

  declared: string[][];

  spawned: string[];

  /** How often the window asked for what runs to be stopped. */
  stops: number[];
} {
  const meta = options.meta ?? META;
  const snapshot: AgentSnapshot = {
    ...EMPTY_SNAPSHOT,
    model: meta.model,
    thinking: meta.thinking as AgentSnapshot["thinking"],
    contextUsed: meta.contextUsed,
    contextTotal: meta.contextTotal,
    contextPercent:
      meta.contextTotal > 0
        ? Math.round((meta.contextUsed / meta.contextTotal) * 100)
        : null,
    ...options.snapshot,
  };
  const sent: string[] = [];
  const deliveries: (PromptDelivery | undefined)[] = [];
  const cleared: WaitingMessages[] = [];
  const resumed: string[] = [];
  const spawned: string[] = [];
  const stops: number[] = [];

  const declared: string[][] = [];
  const transcript = options.items ?? [];
  const tree: TreeSnapshot = options.tree ?? { tree: [], leafId: null };

  return {
    sent,
    deliveries,
    cleared,
    resumed,
    declared,
    spawned,
    stops,
    session: {
      subscribe: () => () => {},
      transcript: () => transcript,
      meta: () => meta,
      snapshot: () => snapshot,
      sessionName: () => options.sessionName ?? "story session",
      sessionFile: () => options.sessionFile,
      sessionStartTs: () => options.startTs,
      promptTemplates: () => options.promptTemplates ?? [],
      modelRows: (filter) => {
        const rows = options.modelRows ?? [];
        if (filter.length === 0) return rows;
        const needle = filter.toLowerCase();
        return rows.filter((row) => {
          const text =
            row.kind === "command" ? row.name : "label" in row ? row.label : "";
          return text.toLowerCase().includes(needle);
        });
      },
      thinkingRows: () => options.thinkingRows ?? [],
      modelCount: () => (options.modelRows ?? []).length,
      thinkingCount: () => (options.thinkingRows ?? []).length,
      streaming: () => options.streaming === true,
      treeSnapshot: () => tree,

      entryImages: () => [],
      send: async (
        text: string,
        images?: PromptImages,
        behavior?: PromptDelivery,
      ) => {
        sent.push(text);
        deliveries.push(behavior);
        void images;
      },

      runBash: (command, onChunk) => {
        spawned.push(command);
        for (const piece of options.bashPieces ?? []) onChunk?.(piece);
        return Promise.resolve({
          command,
          output: options.bashAnswer ?? "",
          exitCode: 0,
        });
      },
      stopBash: () => {
        stops.push(1);
      },
      clearQueue: () => {
        const waiting = options.waiting ?? { steering: [], followUp: [] };
        cleared.push(waiting);
        return waiting;
      },
      interrupt: async () => {},
      stoppedRun: () => options.stoppedRun ?? { waiting: null, queued: 0 },
      resumeRun: async () => {
        resumed.push("resumed");
      },
      resumeNudge: async () => {
        resumed.push("nudged");
      },
      newSession: async () => undefined,
      setActiveTools: (names: readonly string[]) => {
        declared.push([...names]);
      },
      resume: async () => {},
      compact: async () => undefined,
      setModel: async () => {},
      setThinking: () => {},
      navigateTree: async (): Promise<TreeNavigation> => ({
        cancelled: false,
        editorText: undefined,
      }),
      dispose: async () => {},
    },
  };
}

export interface StubSessionListOptions {
  rows?: SessionListRow[];

  previews?: Record<string, SessionPreviewData>;
  removed?: string[];
}

export function stubSessionList(
  options: StubSessionListOptions = {},
): SessionList {
  const rows = options.rows ?? [];
  return {
    rows: async () => rows,
    preview: (row) =>
      options.previews?.[row.path] ?? {
        label: row.label,
        age: row.age,
        items: [],
        empty: true,
      },
    remove: (path): SessionDeleteResult => {
      options.removed?.push(path);
      return { ok: true, method: "trash" };
    },
  };
}

export const sessionRow = (
  path: string,
  label: string,
  age: string,
  caption?: string,
  duration = "32m",
  messages = 12,
): SessionListRow => ({
  path,
  label,
  age,
  messages,
  ...(caption === undefined ? {} : { caption }),
  duration,
});
