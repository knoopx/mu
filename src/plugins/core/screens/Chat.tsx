import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
} from "react";
import {
  Message,
  MessageContent,
  T,
  Toast,
  useAdwaita,
  useToasts,
  type AdwaitaTheme,
  type ToastFn,
  type ToastItem,
} from "adwaita-gpuix";
import {
  type PublicInstance,
  type StyleDesc,
  useWindowSize,
} from "@gpuix/react";
import {
  elevatedShadow,
  mutedText,
  paneFill,
  userBandFill,
} from "../lib/ui/theme";
import { proseMeasure } from "../lib/ui/tokens";
import { ToolStateLine } from "../components/ToolStateLine";
import type { TranscriptItem } from "../lib/agent/transcriptState";
import type { AgentSnapshot } from "../lib/agent/agentService";
import type { ToolImage } from "../lib/agent/content";
import { type TurnStats } from "../lib/agent/turnStats";
import { ChatTranscript } from "../components/ChatTranscript";
import { JumpToLatest } from "../components/JumpToLatest";
import { ImageViewer } from "../components/ImageViewer";
import { ChatComposerSlot } from "../components/ChatComposerSlot";
import { AssistantMessage } from "../components/AssistantMessage";
import { ToolExecution } from "../components/ToolExecution";
import { BashExecutionRow } from "../components/BashExecutionRow";
import { host } from "../../registry";
import { commandSurfaces, dedicatedRowOf } from "../lib/plugin/surfaces";
import {
  composerGap,
  PAGE_INSET,
  pagePad,
  pageTopInset,
  userMessageLineHeight,
} from "../lib/ui/transcriptLayout";
import {
  AttachmentThumbs,
  attachmentsOfBlocks,
  type ComposerAttachment,
} from "../components/composer/attachments";
import {
  type ComposerContextSpec,
  type ComposerPanelRow,
  type ComposerPanelSpec,
} from "../components/composer/Composer";
import { composerPlaceholder } from "../lib/composer/options";
import {
  panelIndex,
  panelTarget,
  type ComposerMode,
} from "../lib/composer/mode";
import {
  composerPanelRows,
  composerPanelSpec,
} from "../components/composer/panels";
import type { ComposerPanelData } from "../lib/composer/panelData";
import { SessionStatusSlot } from "../components/SessionStatusSlot";
import { DaySeparator } from "../components/DaySeparator";
import { useAskSnapshot, useAskUiHost } from "../../interaction/hooks/useAsk";
import { askProgressLabel } from "../../interaction/lib/progress";
import { askStore } from "../../interaction/lib/store";
import type { AskResponse, AskRequest } from "../../interaction/types";
import { Banner } from "../components/Banner";

import type { CommandSurface } from "../lib/plugin/manifest";
import { openChatSession, type ChatSession } from "../lib/session/chatSession";
import {
  dayMarksOf,
  latestStampOf,
  separatorsBeforeOf,
} from "../lib/session/days";
import { sharedPrefixOf } from "../lib/utils/sharedPrefix";
import {
  type SessionList,
  type SessionListRow,
  type SessionPreviewData,
} from "../lib/session/sessionList";
import type { SessionListState } from "../hooks/useSessionList";
import { useChatSession } from "../hooks/useChatSession";
import type { ChatSessionEffects } from "../lib/session/sessionCommands";
import {
  useComposerState,
  type ComposerState,
} from "../hooks/useComposerState";
import { useNewWindow } from "../hooks/useNewWindow";
import { useWindowHandlers } from "../hooks/useWindowHandlers";
import { useTranscriptView } from "../hooks/useTranscriptView";
import { useChatPanels, type ChatPanels } from "../hooks/useChatPanels";
import { useReloadAll } from "../hooks/useReloadAll";
import { useComposerPanelView } from "../hooks/useComposerPanelView";

interface RowPlate {
  item: TranscriptItem;
  stats?: TurnStats;
  seam: string | null;
  seamNode: JSX.Element | null;
  node: JSX.Element;
}

const rowPlates = new Map<string, RowPlate>();

const PLATE_SLACK = 64;

function rowPlateFor(
  item: TranscriptItem,
  stats: TurnStats | undefined,
  seam: string | null,
): RowPlate {
  const kept = rowPlates.get(item.id);
  if (
    kept !== undefined &&
    kept.item === item &&
    kept.stats === stats &&
    kept.seam === seam
  )
    return kept;

  const plate: RowPlate = {
    item,
    ...(stats === undefined ? {} : { stats }),
    seam,
    seamNode:
      seam === null ? null : (
        <DaySeparator key={`day-${item.id}`} label={seam} />
      ),
    node: (
      <TranscriptRow
        key={item.id}
        item={item}
        {...(stats === undefined ? {} : { stats })}
      />
    ),
  };
  rowPlates.set(item.id, plate);
  return plate;
}

function sweepRowPlates(source: readonly TranscriptItem[]): void {
  if (rowPlates.size <= source.length + PLATE_SLACK) return;
  const held = new Set(source.map((item) => item.id));
  for (const id of rowPlates.keys()) if (!held.has(id)) rowPlates.delete(id);
}

interface LogWalk {
  items: readonly TranscriptItem[];
  gapPx: number;
  dayClock: number;
  rows: JSX.Element[];
}

// The log as it was laid out last time, spacers and day marks included.
let logWalk: LogWalk | null = null;

// The gap belongs between the rows, so a row standing at node position `at` is
// followed by the spacer that was already painted for that place.
function pushRowNode(
  rows: JSX.Element[],
  node: JSX.Element,
  at: number,
  gapPx: number,
): void {
  if (at > 0) rows.push(spacerAt(at, gapPx));
  rows.push(node);
}

const spacedLengthOf = (nodes: number): number =>
  nodes === 0 ? 0 : nodes * 2 - 1;

function conversationLog(
  t: AdwaitaTheme,
  source: readonly TranscriptItem[],
  perTurn: Map<string, TurnStats>,
  dayClock: number,
): JSX.Element[] {
  const gapPx = transcriptRowGap(t);
  const walked = logWalk;

  // A day mark is named against the day the log stands on, and the gap is the
  // measure the rows are spaced by: when either moves the marks below the parting
  // are the ones already drawn, and the walk starts again at the row that changed.
  const standing =
    walked !== null && walked.gapPx === gapPx && walked.dayClock === dayClock
      ? walked
      : null;
  const keep = standing === null ? 0 : sharedPrefixOf(standing.items, source);

  const seams = new Map(
    dayMarksOf(source, dayClock).map((mark) => [mark.index, mark.label]),
  );

  const nodesKept = keep + separatorsBeforeOf(source, keep - 1);
  const rows: JSX.Element[] =
    standing === null ? [] : standing.rows.slice(0, spacedLengthOf(nodesKept));

  let at = nodesKept;
  for (let index = keep; index < source.length; index += 1) {
    const item = source[index]!;
    const plate = rowPlateFor(
      item,
      perTurn.get(item.id),
      seams.get(index) ?? null,
    );

    if (plate.seamNode !== null) {
      pushRowNode(rows, plate.seamNode, at, gapPx);
      at += 1;
    }

    pushRowNode(rows, plate.node, at, gapPx);
    at += 1;
  }

  sweepRowPlates(source);
  logWalk = { items: source, gapPx, dayClock, rows };
  return rows;
}

interface ComposerMeta {
  model: string | null;
  thinking: AgentSnapshot["thinking"] | null;
  context: ComposerContextSpec | null;
}

const NO_META: ComposerMeta = { model: null, thinking: null, context: null };

function composerMetaOf(snapshot: AgentSnapshot | null): ComposerMeta {
  if (snapshot === null || snapshot.model == null) return NO_META;
  return {
    model: snapshot.model,
    thinking: snapshot.thinking,
    context: contextSpecOf(snapshot),
  };
}

const emptyTranscript = (
  preview: SessionPreviewData | null,
  items: readonly unknown[],
  isStreaming: boolean,
): boolean => preview === null && items.length === 0 && !isStreaming;

const cwdOf = (props: ChatAppProps): string => props.cwd ?? process.cwd();

const openSessionOf = (
  props: ChatAppProps,
  cwd: string,
): (() => Promise<ChatSession>) =>
  props.openSession ?? (() => openChatSession(cwd));

const snapshotOf = (session: ChatSession | null): AgentSnapshot | null =>
  session?.snapshot() ?? null;

const progressOf = (request: AskRequest | null): string | null =>
  request === null ? null : askProgressLabel(request);

const previewOf = (
  treePreview: SessionPreviewData | null,
  sessions: SessionListState,
  activeSessionRow: SessionListRow | undefined,
): SessionPreviewData | null =>
  treePreview ?? sessions.preview(activeSessionRow);

function chatEffectsOf(
  toast: ToastFn,
  composer: ComposerState,
  sessionsChanged: () => void,
  revealLogEnd: () => void,
): ChatSessionEffects {
  return {
    notify: (message: string) => toast(message),
    composerText: composer.setInput,

    draftText: () => composer.input,

    composerImages: (images) =>
      composer.setAttachments(attachmentsOfBlocks(images)),
    clearAttachments: composer.clearAttachments,

    revealLogEnd,
    sessionsChanged,
  };
}

export function transcriptRowGap(t: AdwaitaTheme): number {
  return t.space.xl;
}

let spacerRun: { gapPx: number; nodes: JSX.Element[] } = {
  gapPx: -1,
  nodes: [],
};

const tailProbe: StyleDesc = { height: 1, width: "100%", flexShrink: 0 };

function spacerAt(i: number, gapPx: number): JSX.Element {
  if (spacerRun.gapPx !== gapPx) spacerRun = { gapPx, nodes: [] };
  const held = spacerRun.nodes[i];
  if (held !== undefined) return held;
  const spacer = (
    <div
      key={`gap-${String(i)}`}
      style={{ height: gapPx, width: "100%", flexShrink: 0 }}
    />
  );
  spacerRun.nodes[i] = spacer;
  return spacer;
}

export function withRowSpacers(
  nodes: JSX.Element[],
  gapPx: number,
): JSX.Element[] {
  const out: JSX.Element[] = [];
  nodes.forEach((node, i) => {
    if (i > 0) out.push(spacerAt(i, gapPx));
    out.push(node);
  });
  return out;
}

export const TranscriptRow = memo(function TranscriptRow({
  item,
  stats,
}: {
  item: TranscriptItem;
  stats?: TurnStats;
}): JSX.Element {
  const body =
    item.kind === "user" ? (
      <UserRow text={item.text} images={item.images} />
    ) : item.kind === "assistant" ? (
      <AssistantMessage item={item} stats={stats} />
    ) : item.kind === "tool" ? (
      (dedicatedRowOf(host(), item) ?? <ToolExecution item={item} />)
    ) : item.kind === "bash" ? (
      <BashExecutionRow item={item} />
    ) : (
      <SystemRow text={item.text} />
    );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        minWidth: 0,
        flexShrink: 0,
      }}
    >
      {body}
    </div>
  );
});

function userCardStyle(t: AdwaitaTheme): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    gap: t.space.xs,
    flexGrow: 0,
    flexShrink: 1,
    alignSelf: "flex-start",
    minWidth: 0,

    maxWidth: proseMeasure(t),
    padding: t.space.md,
    borderRadius: t.radius.sm,
    borderWidth: 0,
    backgroundColor: userBandFill(t),
  };
}

function UserRow({
  text,
  images,
}: {
  text: string;

  images?: ToolImage[];
}): JSX.Element {
  const t = useAdwaita();

  const body = (
    <>
      <T
        size="body"
        color={t.color.text.primary}
        style={{ lineHeight: userMessageLineHeight(t) }}
      >
        {text}
      </T>
      {images !== undefined && images.length > 0 ? (
        <AttachmentThumbs images={images} />
      ) : null}
    </>
  );

  return (
    <Message style={{ paddingLeft: PAGE_INSET, paddingRight: PAGE_INSET }}>
      <MessageContent style={userCardStyle(t)}>{body}</MessageContent>
    </Message>
  );
}

const insetRow: StyleDesc = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  minWidth: 0,
  flexShrink: 0,
  paddingLeft: PAGE_INSET,
  paddingRight: PAGE_INSET,
};

function SystemRow({ text }: { text: string }): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={insetRow}>
      <ToolStateLine icon="info" text={text} color={mutedText(t)} />
    </div>
  );
}

function contextSpecOf(snapshot: AgentSnapshot): ComposerContextSpec | null {
  if (snapshot.contextTotal <= 0) return null;
  return {
    used: snapshot.contextUsed ?? 0,
    total: snapshot.contextTotal,
    reserve: snapshot.contextReserve,
  };
}

export interface ChatAppProps {
  cwd?: string;

  openSession?: () => Promise<ChatSession>;

  sessionList?: SessionList;

  initialMode?: ComposerMode;

  initialInput?: string;

  initialAttachments?: ComposerAttachment[];

  now?: number;

  banners?: unknown;
}

const chatLayer: StyleDesc = {
  position: "relative",
  display: "flex",
  flexDirection: "column",
  width: "100%",
  height: "100%",
  flexGrow: 1,
  flexBasis: 0,
  minHeight: 0,
};

function ToastLayer(props: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}): JSX.Element {
  const t = useAdwaita();
  const win = useWindowSize();
  const offset = t.space.lg;
  const measured = typeof win?.width === "number" && win.width > 0;
  const maxWidth = measured ? Math.max(200, win.width - offset * 2) : undefined;
  return (
    <div
      style={{
        position: "absolute",
        top: offset,
        left: 0,
        width: measured ? win.width : undefined,
        paddingLeft: offset,
        paddingRight: offset,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: t.space.sm,
        pointerEvents: "none",
      }}
    >
      {props.toasts.map((item, i) => (
        <Toast
          key={item.id ?? i}
          message={item.message}
          type={item.type}
          actionLabel={item.actionLabel}
          onAction={item.onAction}
          onDismiss={() => props.onDismiss(item.id ?? "")}
          style={{
            pointerEvents: "auto",
            maxWidth: maxWidth ?? "100%",

            ...(item.type && item.type !== "default"
              ? {}
              : { backgroundColor: t.color.surface.button }),
            boxShadow: elevatedShadow(),
          }}
        />
      ))}
    </div>
  );
}

export function ChatApp(props: ChatAppProps): JSX.Element {
  const { toasts, toast, dismiss } = useToasts();
  return (
    <div style={chatLayer}>
      <ChatAppBody {...props} toast={toast} />
      <ImageViewer />
      <ToastLayer toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}

function ChatAppBody(props: ChatAppProps & { toast: ToastFn }): JSX.Element {
  const t = useAdwaita();
  const toast = props.toast;
  const cwd = cwdOf(props);
  useAskUiHost();
  const ask = useAskSnapshot();

  const composer = useComposerState({
    initialInput: props.initialInput,
    initialAttachments: props.initialAttachments,
    initialMode: props.initialMode,
  });
  const { input, attachments, mode, setMode } = composer;

  const [logEndAsked, setLogEndAsked] = useState(0);
  const askLogEnd = useCallback((): void => {
    setLogEndAsked((count) => count + 1);
  }, []);

  const reloadAll = useReloadAll();
  const chat = useChatSession(
    cwd,
    openSessionOf(props, cwd),
    chatEffectsOf(toast, composer, reloadAll.changed, askLogEnd),
  );
  const { items, isStreaming, session, sessionStart } = chat;

  const panels = useChatPanels({
    cwd,
    toast,
    chat,
    composer,
    sessionList: props.sessionList,
    noteReloadAll: reloadAll.note,
    revealLogEnd: askLogEnd,
  });
  const { workspace, sessions, composerActions, treePreview } = panels;

  const transcriptListRef = useRef<PublicInstance | null>(null);
  // The page the log scrolls in, and the probe standing after the log's last
  // row: the two boxes say at any moment how far the page stands from the end.
  const logSlotRef = useRef<PublicInstance | null>(null);
  const transcriptTailRef = useRef<PublicInstance | null>(null);

  const panelView = useComposerPanelView({
    panels,
    theme: t,
    cwd,
    mode,
    session,
  });
  const preview = previewOf(treePreview, sessions, panelView.activeSessionRow);

  // A command line the shell band is still running holds a row in the log that
  // grows as the command writes. The window stands busy for it exactly as it does
  // while the agent answers, so the same press stops either.
  const lineRunning = useMemo(
    () =>
      items.some((item) => item.kind === "bash" && item.status === "running"),
    [items],
  );
  const busy = isStreaming || lineRunning;

  const running = preview === null && busy;

  const transcript = useTranscriptView({
    items,
    preview,
    mode,
    askOpen: ask.request !== null,
    listRef: transcriptListRef,
    pageRef: logSlotRef,
    tailRef: transcriptTailRef,
    endAsked: logEndAsked,
  });

  const newWindow = useNewWindow(chat.system);
  useWindowHandlers({
    newSession: composerActions.startNewSession,
    newWindow,
  });

  const showBanner = emptyTranscript(preview, items, isStreaming);

  const dayClock = useMemo(
    () => props.now ?? latestStampOf(transcript.source) ?? Date.now(),
    [props.now, transcript.source],
  );

  const transcriptRows: JSX.Element[] = useMemo(
    () => [
      ...conversationLog(t, transcript.source, transcript.stats, dayClock),
      <div key="log-tail" ref={transcriptTailRef} style={tailProbe} />,
    ],
    [t, transcript.source, transcript.stats, dayClock],
  );

  // The bridge hands back one snapshot object until its figures move, so the
  // composer's meta is built when they do and not on every paint of the log.
  const snapshot = snapshotOf(session);
  const composerMeta = useMemo(() => composerMetaOf(snapshot), [snapshot]);

  const onAskAnswer = (response: AskResponse): void => {
    askStore.answer(response);
  };

  const onAskCancel = (): void => {
    askStore.cancel();
    toast("Ask cancelled — the agent was told the run was cancelled");
  };

  const root: StyleDesc = {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 0,
  };

  const content: StyleDesc = {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minHeight: 0,

    paddingBottom: pagePad(t),
    backgroundColor: paneFill(t),
  };

  const logStack: StyleDesc = {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 0,
    minWidth: 0,
    gap: pagePad(t),
    paddingLeft: PAGE_INSET,
    paddingRight: PAGE_INSET,

    paddingTop: pageTopInset(t),
  };

  // The log's own box, and the frame the jump back to its end hangs in.
  const logSlot: StyleDesc = {
    display: "flex",
    flexDirection: "column",
    position: "relative",
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 0,
    minWidth: 0,
  };

  return (
    <div style={root}>
      <div style={content}>
        <div style={logStack}>
          <div ref={logSlotRef} style={logSlot}>
            {showBanner ? (
              <Banner
                cwd={cwd}
                banners={props.banners}
                promptTemplates={() => session?.promptTemplates() ?? []}
                sendInstruction={composerActions.sendInstruction}
              />
            ) : (
              <ChatTranscript
                listRef={transcriptListRef}
                onVisibleRange={transcript.onVisibleRange}
                transcriptRows={transcriptRows}
              />
            )}
            {showBanner || transcript.followsEnd ? null : (
              <JumpToLatest onJump={transcript.toEnd} />
            )}
          </div>
          <ChatComposerSlot
            gap={composerGap(t)}
            ask={{
              request: ask.request,
              onAnswer: onAskAnswer,
              onCancel: onAskCancel,
            }}
            attachments={attachments}
            pasting={composerActions.pasting}
            onRemoveAttachment={composer.removeAttachment}
            composer={{
              value: input,
              onChange: composer.setInput,
              // A draft composer's line goes to the panel that stands it,
              // so the panel state travels with the Enter.
              onSubmit: (value: string) =>
                composerActions.onSubmit(value, panels.panelState),
              mode,
              onMode: setMode,
              panel: panelView.panel,
              isStreaming: busy,

              onAbort: () => chat.abort(),
              onFollowUp: composerActions.onFollowUp,
              onPaste: composerActions.paste,
              onClear: composer.clearComposer,
              onHistory: composerActions.onHistory,
              onComplete: composerActions.completePath,
              placeholder: composerPlaceholder(),
              model: composerMeta.model,
              thinking: composerMeta.thinking,
              context: composerMeta.context,
            }}
          />
          <SessionStatusSlot
            projectPath={workspace.projectPath}
            bookmark={workspace.bookmark}
            items={transcript.source}
            running={running}
            sessionStart={preview?.startTs ?? sessionStart}
            now={props.now}
            progress={progressOf(ask.request)}
          />
        </div>
      </div>
    </div>
  );
}
