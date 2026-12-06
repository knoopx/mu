import { useCallback, useMemo, useRef } from "react";
import type { ToastFn } from "adwaita-gpuix";
import { useWindowSize } from "@gpuix/react";
import {
  draftMode,
  panelIsWorkedOn,
  panelQuery,
  panelTarget,
  transition,
  type ComposerTarget,
} from "../lib/composer/mode";
import { liveSessionList, type SessionList } from "../lib/session/sessionList";
import type { ChatSessionState } from "./useChatSession";
import type { ComposerState } from "./useComposerState";
import { useChatComposer, type ChatComposerActions } from "./useChatComposer";
import { panelSurfaces } from "../lib/plugin/surfaces";
import type { PanelServices } from "../lib/plugin/manifest";
import { host } from "../../registry";
import { useFileList } from "./useFileList";
import { useFilePreview } from "./useFilePreview";
import { useSessionList, type SessionListState } from "./useSessionList";
import { useThemePanel, type ThemePanelState } from "./useThemePanel";
import {
  usePathCompletion,
  type PathPanelState,
} from "./usePathCompletion";
import { useUserMessages, type UserMessagesState } from "./useUserMessages";
import { useWorkspaceStatus } from "./useWorkspaceStatus";
import type { WorkspaceStatus } from "../lib/workspace/workspaceStatus";
import { useSessionTree, type SessionTreeApi } from "./useSessionTree";
import type { TreeRow } from "../lib/session/sessionTree";
import { useTreePreview } from "./useTreePreview";
import { usePanelStates } from "./usePanelStates";
import type { ComposerPreviewSpec } from "../components/composer/Composer";
import type { SessionPreviewData } from "../lib/session/sessionList";
import type { ChatSession, TreeSnapshot } from "../lib/session/chatSession";

export interface ChatPanelsOptions {
  cwd: string;
  toast: ToastFn;

  chat: ChatSessionState;
  composer: ComposerState;

  sessionList?: SessionList;

  noteReloadAll(reload: () => void): void;

  revealLogEnd?(): void;
}

export interface ChatPanels {
  target: ComposerTarget | null;
  query: string;
  workspace: WorkspaceStatus;
  windowHeight: number | undefined;

  sessions: SessionListState;
  userMessages: UserMessagesState;
  themePanel: ThemePanelState;
  path: PathPanelState;

  panelState: ReadonlyMap<ComposerTarget, unknown>;
  composerActions: ChatComposerActions;
  previewFor(path: string): ComposerPreviewSpec;

  treeSnapshot: TreeSnapshot | null;
  tree: SessionTreeApi;
  treePreview: SessionPreviewData | null;
}

const sessionNameOf = (session: ChatSession | null): string =>
  session?.sessionName() ?? "this session";

const treeSnapshotOf = (
  treeOpen: boolean,
  session: ChatSession | null,
): TreeSnapshot | null => (treeOpen ? (session?.treeSnapshot() ?? null) : null);

export function useChatPanels(options: ChatPanelsOptions): ChatPanels {
  const {
    cwd,
    toast,
    chat,
    composer,
    sessionList,
    noteReloadAll,
    revealLogEnd,
  } = options;
  const { items, session, navigateTree } = chat;
  const { mode, setMode } = composer;

  const windowSize = useWindowSize();
  const workspace = useWorkspaceStatus(cwd);
  const target = panelTarget(mode);
  const query = panelQuery(mode);

  const sessions = useSessionList(
    sessionList ?? liveSessionList,
    cwd,
    target === "session",
  );
  const userMessages = useUserMessages(
    cwd,
    target === "userMessageHistory",
    items,
    sessionNameOf(session),
  );
  // The folder is walked only while a panel that lists it stands: the walk is a
  // read of the disk, and no paint of the log pays for one.
  const files = useFileList(cwd, panelIsWorkedOn(mode, "file"));

  noteReloadAll((): void => {
    sessions.reload();
    userMessages.reload();
    files.reload();
  });

  const themePanel = useThemePanel(mode);
  // The folder under the caret is read off the window's thread, and the letters
  // narrowing it are matched against what was read: no keystroke of a path waits
  // on the filesystem.
  const path = usePathCompletion(cwd, mode);
  const previewFor = useFilePreview(cwd);

  const composerActions = useChatComposer({
    toast,
    chat,
    themePanel,
    session,
    removeSession: sessions.remove,
    removeFile: files.remove,
    openFile: files.open,
    editFile: files.edit,
    composer,
    revealLogEnd,
  });

  const surfaces = useMemo(() => panelSurfaces(host()), []);

  // The actions a panel is handed. A panel hook keeps them in a dependency array,
  // so they stand once and read the standing composer off a reference: a fresh
  // object on every paint wakes every panel watching them, and a woken panel that
  // writes state repaints the whole window.
  const standing = useRef({ actions: composerActions, mode, setMode });
  standing.current = { actions: composerActions, mode, setMode };
  const panelServices: PanelServices = useMemo(
    () => ({
      pickText: (text: string): void => standing.current.actions.pickText(text),
      sendInstruction: (text: string): void =>
        standing.current.actions.sendInstruction(text),
      runCommand: (command: string): void =>
        standing.current.actions.runBash(command),
      clearQuery: (): void => standing.current.actions.clearQuery(),
      descend: (target: ComposerTarget): void =>
        standing.current.actions.descend(target),
      // The panel asks for a composer of its own: the band steps aside, and the
      // line that stands is new every time the ask is made.
      compose: (target: ComposerTarget): void =>
        standing.current.setMode(
          transition(standing.current.mode, { type: "openCompose", target }),
        ),
    }),
    [],
  );

  const panelState = usePanelStates(surfaces, (surface) => ({
    cwd,
    toast,
    query,
    open: target === surface.target,
    composing: mode.kind === "compose" && mode.target === surface.target,
    workedOn: panelIsWorkedOn(mode, surface.target),
    files,
    windowWidth: windowSize?.width,
    windowHeight: windowSize?.height,
    actions: panelServices,
  }));

  const treeSnapshot = useMemo(
    () => treeSnapshotOf(target === "tree", session),
    [target, session, items.length],
  );

  const jumpTree = useCallback(
    (row: TreeRow): void => {
      navigateTree(row);
      setMode(draftMode());
    },
    [navigateTree, setMode],
  );

  const tree = useSessionTree({
    data: treeSnapshot,
    enabled: target === "tree",
    query,
    onNavigate: jumpTree,
  });
  const treePreview = useTreePreview(treeSnapshot, tree.selected);

  return {
    target,
    query,
    workspace,
    windowHeight: windowSize?.height,
    sessions,
    userMessages,
    themePanel,
    path,
    panelState,
    composerActions,
    previewFor,
    treeSnapshot,
    tree,
    treePreview,
  };
}
