import {
  Fragment,
  useState,
  type Dispatch,
  type JSX,
  type SetStateAction,
} from "react";
import { useWindowSize } from "@gpuix/react";
import { useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import type { CommandSurface } from "../../src/plugins/core/lib/plugin/manifest";
import { Composer } from "../../src/plugins/core/components/composer/Composer";
import type {
  ComposerContextSpec,
  ComposerPanelRow,
  ComposerPreviewSpec,
} from "../../src/plugins/core/components/composer/Composer";
import {
  composerPanelRows,
  composerPanelSpec,
} from "../../src/plugins/core/components/composer/panels";
import { host } from "../../src/plugins/registry";
import {
  RepoSourceProvider,
  type RepoSource,
} from "../../src/plugins/vcs/components/RepoSource";
import {
  commandSurfaces,
  panelSurfaces,
} from "../../src/plugins/core/lib/plugin/surfaces";
import { pickComposerRow } from "../../src/plugins/core/lib/composer/panelActions";
import { submitComposerDraft } from "../../src/plugins/core/lib/composer/composeSubmit";
import {
  panelIsWorkedOn,
  panelQuery,
  transition,
  type ComposerMode,
  type ComposerTarget,
  type PickIntent,
} from "../../src/plugins/core/lib/composer/mode";
import type { ComposerPanelData } from "../../src/plugins/core/lib/composer/panelData";
import type { UserMessage } from "../../src/plugins/core/lib/composer/userMessageHistory";
import type { ThinkingLevel } from "../../src/plugins/core/lib/agent/agentService";
import type { ChatSession } from "../../src/plugins/core/lib/session/chatSession";
import type {
  SessionListRow,
  SessionPreviewData,
} from "../../src/plugins/core/lib/session/sessionList";
import type { TreeSnapshot } from "../../src/plugins/core/lib/session/chatSession";
import type { TreeRow } from "../../src/plugins/core/lib/session/sessionTree";
import { useSessionTree } from "../../src/plugins/core/hooks/useSessionTree";
import { useThemePanel } from "../../src/plugins/core/hooks/useThemePanel";
import { usePathCompletion } from "../../src/plugins/core/hooks/usePathCompletion";
import { useFileList } from "../../src/plugins/core/hooks/useFileList";
import type { FileListState } from "../../src/plugins/core/hooks/useFileList";
import { stubChatSession } from "../chatSource";
import { STAGE_REPO } from "../fixtures/repo";
import { stage, type Screen, type StageOptions } from "../harness";

export interface PanelSpy {
  picks: { key: string; label: string; intent: PickIntent }[];
  deletes: string[];
  opens: string[];
  edits: string[];
  modes: ComposerMode[];
  sent: string[];
  notices: string[];
  runs: string[];
  completed: number;
  aborted: number;
  histories: number;

  models: string[];
  thinking: string[];
  resumes: string[];
  commands: string[];
  system: string[];
}

export const newSpy = (): PanelSpy => ({
  picks: [],
  deletes: [],
  opens: [],
  edits: [],
  modes: [],
  sent: [],
  notices: [],
  runs: [],
  completed: 0,
  aborted: 0,
  histories: 0,
  models: [],
  thinking: [],
  resumes: [],
  commands: [],
  system: [],
});

export interface ComposerScene {
  mode: ComposerMode;
  value?: string;

  cwd?: string;

  repo?: RepoSource;

  session?: ChatSession;

  commands?: readonly CommandSurface[];
  sessionRows?: readonly SessionListRow[];
  sessionPreviews?: Record<string, SessionPreviewData>;
  userMessages?: readonly UserMessage[];
  tree?: TreeSnapshot | null;

  previewFor?: (path: string) => ComposerPreviewSpec;

  spy?: PanelSpy;

  isStreaming?: boolean;
  model?: string | null;
  thinking?: string | null;
  context?: ComposerContextSpec | null;
  placeholder?: string;
}

const rowLabel = (row: ComposerPanelRow): string => {
  const record = row as unknown as {
    name?: string;
    label?: string;
    key?: string;
  };
  return record.name ?? record.label ?? record.key ?? "";
};

interface StageParts {
  props: ComposerScene;
  theme: AdwaitaTheme;
  size: ReturnType<typeof useWindowSize>;
  mode: ComposerMode;
  session: ChatSession;
  themePanel: ComposerPanelData["themePanel"];
  path: ComposerPanelData["path"];
  files: FileListState;
  panelState: Map<ComposerTarget, unknown>;
  spy: PanelSpy;
  tree: ReturnType<typeof useSessionTree>;
  setValue: Dispatch<SetStateAction<string>>;
  setMode: Dispatch<SetStateAction<ComposerMode>>;
}

const stageCwd = (props: ComposerScene): string => props.cwd ?? process.cwd();

function useStagePanels(
  props: ComposerScene,
  mode: ComposerMode,
  size: ReturnType<typeof useWindowSize>,
  setValue: (text: string) => void,
  setMode: (next: ComposerMode) => void,
  spy: PanelSpy,
  files: FileListState,
): Map<ComposerTarget, unknown> {
  const panelState = new Map<ComposerTarget, unknown>();
  for (const surface of panelSurfaces(host())) {
    if (surface.use === undefined) continue;
    panelState.set(
      surface.target,
      surface.use({
        cwd: stageCwd(props),
        toast: (message: string): string => message,
        query: panelQuery(mode),
        open: mode.kind === "pick" && mode.target === surface.target,
        composing: mode.kind === "compose" && mode.target === surface.target,
        workedOn: panelIsWorkedOn(mode, surface.target),
        files,
        windowWidth: size?.width,
        windowHeight: size?.height,
        actions: {
          pickText: (text) => {
            setValue(text);
          },
          sendInstruction: (text) => {
            spy.sent.push(text);
          },
          runCommand: (command) => {
            spy.runs.push(command);
          },
          clearQuery: () => {
            setValue("");
            if (mode.kind !== "draft") setMode({ ...mode, query: "" });
          },
          descend: (target) =>
            setMode(transition(mode, { type: "descend", target })),
          compose: (target) => {
            const next = transition(mode, { type: "openCompose", target });
            spy.modes.push(next);
            setMode(next);
          },
        },
      }),
    );
  }
  return panelState;
}

function stageActions(parts: StageParts) {
  const { mode, themePanel, panelState, spy, setValue, setMode } = parts;
  return {
    mode,
    toast: (message: string): string => message,
    setInput: (text: string) => setValue(text),
    appendInput: (text: string) => setValue((prev) => prev + text),
    setMode: (next: ComposerMode) => {
      spy.modes.push(next);
      setMode(next);
    },
    themePanel,
    runCommand: (name: string) => {
      spy.commands.push(name);
    },
    system: (text: string) => {
      spy.system.push(text);
    },
    setModel: (ref: string) => {
      spy.models.push(ref);
    },
    setThinking: (level: ThinkingLevel) => {
      spy.thinking.push(String(level));
    },
    resumeSession: (path: string, done: () => void) => {
      spy.resumes.push(path);
      done();
    },
    panelState,
  };
}

function stagePanelData(
  parts: StageParts,
  actions: ReturnType<typeof stageActions>,
): ComposerPanelData {
  const {
    props,
    theme,
    size,
    mode,
    session,
    themePanel,
    path,
    panelState,
    spy,
    tree,
  } = parts;
  return {
    cwd: stageCwd(props),
    theme,
    mode,
    query: panelQuery(mode),
    commands: props.commands ?? commandSurfaces(host()),
    session,
    themePanel,
    path,
    sessionRows: props.sessionRows ?? [],
    sessionsLoading: false,
    sessionsError: null,
    userMessages: props.userMessages ?? [],
    userMessagesLoading: false,
    userMessagesError: null,
    tree,
    panelState,
    previewFor:
      props.previewFor ??
      ((path: string) => ({ path, lines: [], note: "no preview staged" })),
    windowHeight: size?.height,
    onPick: (row, intent) => {
      spy.modes.push(mode);
      spy.picks.push({ key: row.key, label: rowLabel(row), intent });
      pickComposerRow(row, actions, intent);
    },
    onDelete: (row) => {
      spy.deletes.push(row.key);
    },
    onOpen: (row) => {
      spy.opens.push(row.key);
    },
    onEdit: (row) => {
      spy.edits.push(row.key);
    },
  };
}

function ComposerStage(props: ComposerScene): JSX.Element {
  const theme = useAdwaita();
  const size = useWindowSize();
  const spy = props.spy ?? newSpy();
  const [value, setValue] = useState(props.value ?? "");
  const [mode, setMode] = useState<ComposerMode>(props.mode);
  const session = props.session ?? stubChatSession().session;

  const themePanel = useThemePanel(mode);
  // The folder and the path under the caret are read by the app's own hooks: the
  // stage stands in for the window, and the reads it stands for are the app's.
  const path = usePathCompletion(stageCwd(props), mode);
  const files = useFileList(stageCwd(props), true);
  const tree = useSessionTree({
    data: props.tree ?? null,
    enabled: true,
    query: panelQuery(mode),
    onNavigate: (_row: TreeRow) => undefined,
  });
  const panelState = useStagePanels(
    props,
    mode,
    size,
    setValue,
    setMode,
    spy,
    files,
  );

  const parts: StageParts = {
    props,
    theme,
    size,
    mode,
    session,
    themePanel,
    path,
    files,
    panelState,
    spy,
    setValue,
    setMode,
    tree,
  };
  const actions = stageActions(parts);
  const data = stagePanelData(parts, actions);

  const rows = composerPanelRows(data);
  const spec = composerPanelSpec(data, rows);

  return (
    <div
      style={{
        width: size?.width ?? 1280,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Composer
        value={value}
        onChange={setValue}
        onSubmit={(sent) => {
          // A draft composer's line answers the panel that stood it, the way the
          // window's composer does; every other line is a prompt.
          if (mode.kind === "compose") {
            submitComposerDraft(mode.target, sent, {
              host: host(),
              mode,
              panelState,
              toast: (message: string): string => {
                spy.notices.push(message);
                return message;
              },
              setMode: (next: ComposerMode): void => {
                spy.modes.push(next);
                setMode(next);
              },
            });
            return;
          }
          spy.sent.push(sent);
        }}
        mode={mode}
        onMode={(next) => {
          spy.modes.push(next);
          setMode(next);
        }}
        panel={spec}
        isStreaming={props.isStreaming === true}
        onAbort={() => {
          spy.aborted += 1;
        }}
        onComplete={() => {
          spy.completed += 1;
        }}
        onHistory={() => {
          spy.histories += 1;
        }}
        model={props.model ?? null}
        thinking={props.thinking ?? null}
        context={props.context ?? null}
        placeholder={props.placeholder}
      />
    </div>
  );
}

export function composerNode(scene: ComposerScene): JSX.Element {
  return (
    <RepoSourceProvider source={scene.repo ?? STAGE_REPO}>
      <ComposerStage {...scene} />
    </RepoSourceProvider>
  );
}

export const composerScene = async (
  scene: ComposerScene,
  options: StageOptions = {},
): Promise<Screen> => stage(composerNode(scene), options);

export const hintWords = (screen: Screen): string[] => {
  const ink = screen.inkOf("");
  const bottom = Math.max(...ink.map((entry) => entry.y));
  return ink
    .filter((entry) => Math.abs(entry.y - bottom) <= 8)
    .map((entry) => entry.text.trim());
};
