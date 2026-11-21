import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  readSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { join } from "node:path";
import {
  AgentSessionRuntime,
  type AgentSessionRuntimeDiagnostic,
  createAgentSessionFromServices,
  createAgentSessionRuntime,
  createAgentSessionServices,
  createCodemodeExtension,
  getAgentDir,
  SessionManager,
  type ContextUsage,
  type SessionInfo,
  type AgentSession,
  type AgentSessionEventListener,
  type CreateAgentSessionRuntimeFactory,
  type PromptOptions,
  type SessionTreeNode,
} from "@earendil-works/pi-coding-agent";
import { droppedExtensionsOf } from "./extensionLoad";
import { stoppedRunOf, type StoppedRun } from "./runState";
import { enabledModelScope, inScope } from "./modelScope";
import { agentSettingsManager } from "./settings";
import { sessionToolSelection } from "./toolSelection";
import { host } from "../../../registry";
import { agentExtensions, agentTools } from "../plugin/surfaces";

export type { SessionInfo } from "@earendil-works/pi-coding-agent";

export type SessionState = "pending" | "finished" | "unknown";
export type ThinkingLevel = AgentSession["thinkingLevel"];
export type AgentModel = NonNullable<AgentSession["model"]>;
export type AgentState = AgentSession["state"];
export type AgentAvailableModel = ReturnType<
  NonNullable<AgentSession["modelRuntime"]>["getAllModels"]
>[number];

export interface AgentOptions {
  cwd?: string;

  agentDir?: string;

  resumeSessionPath?: string;

  model?: string;
}

const RESUME_DOOR = "mu:resume";
const RESUME_PRESS = "Continue.";

const appToolSelection = () => sessionToolSelection(agentTools(host()));

const isolatedResourceLoaderOptions = () => ({
  noExtensions: true,
  disabledBuiltinExtensions: ["mcp", "codemode", "tool-search"],
  noSkills: true,
  noThemes: true,
  extensionFactories: [...agentExtensions(host()), createCodemodeExtension()],
});

function readDefaultModelRef(agentDir: string): string | undefined {
  try {
    const settings = JSON.parse(
      readFileSync(join(agentDir, "settings.json"), "utf8"),
    ) as {
      defaultModel?: unknown;
    };
    return typeof settings.defaultModel === "string"
      ? settings.defaultModel
      : undefined;
  } catch {
    return undefined;
  }
}

export interface BashRun {
  command: string;
  output: string;
  exitCode: number | undefined;

  /**
   * The line was stopped before it ended, so the output is only what it managed
   * to write, and there is no code to report.
   */
  stopped?: boolean;
}

export interface AgentSnapshot {
  model: string;
  thinking: ThinkingLevel;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  contextUsed: number | null;
  contextTotal: number;
  contextPercent: number | null;

  contextReserve: number;
}

export interface SessionDeleteResult {
  ok: boolean;

  method: "trash" | "unlink";
  error?: string;
}

export interface AgentSessionHandle {
  bridge: AgentBridge;

  dispose: () => Promise<void>;
}

export async function createAgentSessionHandle(
  opts: AgentOptions = {},
): Promise<AgentSessionHandle> {
  const cwd = opts.cwd ?? process.cwd();
  const agentDir = opts.agentDir ?? getAgentDir();

  const initialSessionManager = opts.resumeSessionPath
    ? SessionManager.open(opts.resumeSessionPath, undefined, cwd)
    : SessionManager.create(cwd);

  const createRuntime: CreateAgentSessionRuntimeFactory = async ({
    cwd: effectiveCwd,
    agentDir: effectiveAgentDir,
    sessionManager,
    sessionStartEvent,
  }) => {
    const services = await createAgentSessionServices({
      cwd: effectiveCwd,
      agentDir: effectiveAgentDir,

      settingsManager: agentSettingsManager(effectiveCwd, effectiveAgentDir),
      resourceLoaderOptions: isolatedResourceLoaderOptions(),
    });

    const scope = await enabledModelScope(
      services.settingsManager.getEnabledModels(),
      () => services.modelRuntime.getModels(),
    );
    const created = await createAgentSessionFromServices({
      services,
      sessionManager,
      sessionStartEvent,

      scopedModels: scope.models,
      ...appToolSelection(),
      customTools: agentTools(host()),
    });

    const dropped = droppedExtensionsOf(services.resourceLoader);
    for (const diagnostic of dropped)
      console.error(`[mu] ${diagnostic.message}`);

    const diagnostics: AgentSessionRuntimeDiagnostic[] = [
      ...services.diagnostics,
      ...dropped,
      ...scope.warnings.map((message) => ({
        type: "warning" as const,
        message,
      })),
    ];
    return { ...created, services, diagnostics };
  };

  const runtime = await createAgentSessionRuntime(createRuntime, {
    cwd,
    agentDir,
    sessionManager: initialSessionManager,
  });

  const bridge = new AgentBridge(runtime);

  const modelRef = opts.model ?? readDefaultModelRef(agentDir);
  if (modelRef) {
    const slash = modelRef.indexOf("/");
    const provider = slash >= 0 ? modelRef.slice(0, slash) : modelRef;
    const modelId = slash >= 0 ? modelRef.slice(slash + 1) : modelRef;
    await bridge.setModel(provider, modelId);
  }

  return {
    bridge,
    dispose: () => runtime.dispose(),
  };
}

interface SnapshotKey {
  session: AgentSession;
  sessionId: string;
  leafId: string | null;
  entryCount: number;
  modelRef: string;
  thinking: ThinkingLevel;
}

const trashArgs = (sessionPath: string): string[] =>
  sessionPath.startsWith("-") ? ["--", sessionPath] : [sessionPath];

function trashComplaint(trashed: SpawnSyncReturns<string>): string {
  const said: string[] = [];
  if (trashed.error) said.push(trashed.error.message);
  const stderr = trashed.stderr?.trim();
  if (stderr !== undefined && stderr !== "")
    said.push(stderr.split("\n")[0] ?? stderr);
  const hint = said.join(" \u00b7 ");
  return hint === "" ? "" : `(trash: ${hint})`;
}

const sameSnapshotKey = (a: SnapshotKey, b: SnapshotKey): boolean =>
  a.session === b.session &&
  a.sessionId === b.sessionId &&
  a.leafId === b.leafId &&
  a.entryCount === b.entryCount &&
  a.modelRef === b.modelRef &&
  a.thinking === b.thinking;

export class AgentBridge {
  private _listener: AgentSessionEventListener | undefined;
  private _unsubscribe: (() => void) | undefined;
  private _snapshot: { key: SnapshotKey; value: AgentSnapshot } | undefined;

  constructor(private readonly runtime: AgentSessionRuntime) {}

  get contextWindow(): number | undefined {
    const model = this.model as { contextWindow?: number } | undefined;
    return model?.contextWindow;
  }

  contextUsage(): ContextUsage | undefined {
    return this.session.getContextUsage();
  }

  private contextReserve(): number {
    const model = this.model;
    if (model === undefined) return 0;
    const { enabled, reserveTokens } =
      this.session.settingsManager.getCompactionSettings(model);
    return enabled ? Math.max(0, reserveTokens) : 0;
  }

  snapshot(): AgentSnapshot {
    const key = this.snapshotKey();
    const cached = this._snapshot;
    if (cached !== undefined && sameSnapshotKey(cached.key, key))
      return cached.value;

    const session = this.session;
    const stats = session.getSessionStats();
    const usage = this.contextUsage();
    const value: AgentSnapshot = {
      model: key.modelRef,
      thinking: key.thinking,
      tokensIn: stats.tokens.input + stats.tokens.cacheRead,
      tokensOut: stats.tokens.output,
      cost: stats.cost,
      contextUsed: usage?.tokens ?? null,
      contextTotal: usage?.contextWindow ?? this.contextWindow ?? 0,
      contextPercent: usage?.percent ?? null,
      contextReserve: this.contextReserve(),
    };
    this._snapshot = { key, value };
    return value;
  }

  private snapshotKey(): SnapshotKey {
    const manager = this.session.sessionManager;
    const model = this.model;
    return {
      session: this.session,
      sessionId: manager.getSessionId(),
      leafId: manager.getLeafId(),
      entryCount: manager.getEntryCount(),
      modelRef: model ? `${model.provider}/${model.id}` : "no-model",
      thinking: this.thinkingLevel,
    };
  }

  get session(): AgentSession {
    return this.runtime.session;
  }

  get state(): AgentState {
    return this.session.state;
  }

  get model(): AgentModel | undefined {
    return this.session.model;
  }

  get thinkingLevel(): ThinkingLevel {
    return this.session.thinkingLevel;
  }

  get availableModels(): AgentAvailableModel[] {
    return inScope<AgentAvailableModel>(
      this.session.scopedModels,
      this.session.modelRuntime.getAllModels(),
    );
  }

  get thinkingLevels(): ThinkingLevel[] {
    return this.session.getAvailableThinkingLevels();
  }

  get isStreaming(): boolean {
    return this.session.isStreaming;
  }

  get sessionId(): string {
    return this.session.sessionId;
  }

  get sessionFile(): string | undefined {
    return this.session.sessionFile;
  }

  async send(
    text: string,
    images?: PromptOptions["images"],
    streamingBehavior?: PromptOptions["streamingBehavior"],
  ): Promise<void> {
    // mu has no slash commands: the words the composer holds are the words the
    // agent is sent, so a line starting with a slash stays a line of text.
    await this.session.prompt(text, {
      images,
      streamingBehavior,
      expandPromptTemplates: false,
    });
  }

  interrupt(): Promise<void> {
    return this.session.abort();
  }

  // pi hands the output over in pieces as the command writes it, already freed of
  // the terminal sequences and control characters a log cannot draw.
  runBash(
    command: string,
    onChunk?: (chunk: string) => void,
  ): Promise<BashRun> {
    return this.session.executeBash(command, onChunk).then((result) => ({
      command,
      output: result.output,
      exitCode: result.exitCode,
      ...(result.cancelled ? { stopped: true } : {}),
    }));
  }

  /** Stops the command lines this window is running, however many stand. */
  stopBash(): void {
    this.session.abortBash();
  }

  clearQueue(): { steering: string[]; followUp: string[] } {
    return this.session.clearQueue();
  }

  stoppedRun(): StoppedRun {
    return stoppedRunOf(this.state.messages, this.session.pendingMessageCount);
  }

  continueRun(): Promise<void> {
    return this.session.agent.continue();
  }

  nudgeRun(): Promise<void> {
    return this.session.sendCustomMessage(
      {
        customType: RESUME_DOOR,
        content: RESUME_PRESS,
        display: false,
        details: { askedBy: "empty-composer" },
      },
      { triggerTurn: true },
    );
  }

  navigateTree(
    targetId: string,
    options?: {
      summarize?: boolean;
      customInstructions?: string;
      replaceInstructions?: boolean;
      label?: string;
    },
  ): Promise<{
    editorText?: string;
    cancelled: boolean;
    aborted?: boolean;
    summaryEntry?: unknown;
  }> {
    return this.session.navigateTree(targetId, options);
  }

  async setModel(provider: string, modelId: string): Promise<void> {
    const model = this.session.modelRuntime.getModel(provider, modelId);
    if (!model) throw new Error(`Unknown model ${provider}/${modelId}`);
    await this.session.setModel(model);
  }

  setThinkingLevel(level: ThinkingLevel): void {
    this.session.setThinkingLevel(level);
  }

  compact(customInstructions?: string): Promise<unknown> {
    return this.session.compact(customInstructions);
  }

  setActiveTools(names: readonly string[]): void {
    this.session.setActiveToolsByName([...names]);
  }

  async newSession(): Promise<string | undefined> {
    const carried = this.model;
    const carriedThinking = this.thinkingLevel;
    const result = await this.runtime.newSession();
    if (result.cancelled) throw new Error("New session was cancelled");
    this._resubscribe();
    if (!carried) return undefined;
    const ref = `${carried.provider}/${carried.id}`;
    try {
      await this.setModel(carried.provider, carried.id);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return `New session kept the default model: ${ref} is unavailable (${reason})`;
    }
    this.setThinkingLevel(carriedThinking);
    return undefined;
  }

  async resumeSession(sessionPath: string): Promise<void> {
    const result = await this.runtime.switchSession(sessionPath, {
      cwdOverride: this.runtime.cwd,
    });
    if (result.cancelled) throw new Error("Session resume was cancelled");
    this._resubscribe();
  }

  subscribe(listener: AgentSessionEventListener): () => void {
    this._listener = listener;
    this._resubscribe();
    return () => {
      this._unsubscribe?.();
      this._unsubscribe = undefined;
      this._listener = undefined;
    };
  }

  private _resubscribe(): void {
    this._unsubscribe?.();
    this._unsubscribe = undefined;
    if (this._listener)
      this._unsubscribe = this.session.subscribe(this._listener);
  }

  static listSessions(cwd: string): Promise<SessionInfo[]> {
    return SessionManager.list(cwd);
  }

  static deleteSession(sessionPath: string): SessionDeleteResult {
    if (!existsSync(sessionPath))
      return {
        ok: false,
        method: "trash",
        error: "Session file is already gone",
      };
    const trashed = spawnSync("trash", trashArgs(sessionPath), {
      encoding: "utf8",
    });
    if (trashed.status === 0 || !existsSync(sessionPath))
      return { ok: true, method: "trash" };
    try {
      unlinkSync(sessionPath);
      return { ok: true, method: "unlink" };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      const complaint = trashComplaint(trashed);
      return {
        ok: false,
        method: "unlink",
        error: complaint === "" ? reason : `${reason} ${complaint}`,
      };
    }
  }

  static readSessionTree(sessionPath: string, cwd: string): SessionTreeNode[] {
    return SessionManager.open(sessionPath, undefined, cwd).getTree();
  }

  static readSessionMessages(sessionPath: string, cwd: string): unknown[] {
    return SessionManager.open(
      sessionPath,
      undefined,
      cwd,
    ).buildSessionContext().messages as unknown[];
  }

  static readSessionStartTs(sessionPath: string): number | undefined {
    let fd: number | undefined;
    try {
      fd = openSync(sessionPath, "r");
      const buffer = Buffer.alloc(2048);
      const read = readSync(fd, buffer, 0, 2048, 0);
      const first = buffer.subarray(0, read).toString("utf8").split("\n")[0];
      const entry = JSON.parse(first) as { timestamp?: unknown };
      const ts =
        typeof entry.timestamp === "string"
          ? Date.parse(entry.timestamp)
          : Number.NaN;
      return Number.isFinite(ts) ? ts : undefined;
    } catch {
      return undefined;
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }

  static readSessionState(sessionPath: string): SessionState {
    let fd: number | undefined;
    try {
      const { size } = statSync(sessionPath);
      if (size === 0) return "unknown";
      fd = openSync(sessionPath, "r");
      const chunk = 65536;
      let offset = size;
      let tail = "";
      while (offset > 0) {
        const len = Math.min(chunk, offset);
        offset -= len;
        const buffer = Buffer.alloc(len);
        const read = readSync(fd, buffer, 0, len, offset);
        tail = buffer.subarray(0, read).toString("utf8") + tail;
        const lines = tail.split("\n");

        const firstComplete = offset === 0;
        for (let i = lines.length - 1; i >= (firstComplete ? 0 : 1); i--) {
          const line = lines[i];
          if (line === "") continue;
          const state = sessionStateOfLine(line);
          if (state !== null) return state;
        }
      }
      return "unknown";
    } catch {
      return "unknown";
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }
}

const sessionStateOfLine = (line: string): SessionState | null => {
  try {
    const entry = JSON.parse(line) as {
      type?: unknown;
      message?: { role?: unknown };
    };
    if (entry.type !== "message" || entry.message === undefined) return null;
    return entry.message.role === "assistant" ? "finished" : "pending";
  } catch {
    return null;
  }
};
