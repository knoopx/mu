import type { AdwaitaTheme } from "adwaita-gpuix";
import type { CommandSurface } from "../plugin/manifest";
import type {
  ComposerPanelRow,
  ComposerPreviewSpec,
} from "../../components/composer/Composer";
import type { ChatSession } from "../session/chatSession";
import type { SessionListRow } from "../session/sessionList";
import type { SessionTreeApi } from "../../hooks/useSessionTree";
import type { ThemePanelState } from "../../hooks/useThemePanel";
import type { PathPanelState } from "../../hooks/usePathCompletion";
import type { ComposerMode, ComposerTarget, PickIntent } from "./mode";
import type { UserMessage } from "./userMessageHistory";

export interface ComposerPanelData {
  cwd: string;
  theme: AdwaitaTheme;
  mode: ComposerMode;
  query: string;

  commands: readonly CommandSurface[];
  session: ChatSession | null;
  themePanel: ThemePanelState;
  sessionRows: readonly SessionListRow[];
  sessionsLoading: boolean;
  sessionsError: string | null;
  userMessages: readonly UserMessage[];
  userMessagesLoading: boolean;
  userMessagesError: string | null;
  tree: SessionTreeApi;
  path: PathPanelState;

  panelState: ReadonlyMap<ComposerTarget, unknown>;
  previewFor(path: string): ComposerPreviewSpec;

  windowHeight: number | undefined;
  onPick: (row: ComposerPanelRow, intent: PickIntent) => void;
  onDelete: (row: ComposerPanelRow) => void;
  onOpen: (row: ComposerPanelRow) => void;
  onEdit: (row: ComposerPanelRow) => void;
}
