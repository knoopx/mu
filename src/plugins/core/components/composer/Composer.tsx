import { type JSX, type ReactNode, useMemo } from "react";
import {
  T,
  isRenderableImage,
  useAdwaita,
  type AdwaitaTheme,
  type IconName,
} from "adwaita-gpuix";
import type { EventPayload } from "@gpuix/native";
import {
  type LinearGradientBackground,
  type PublicInstance,
  type StyleDesc,
} from "@gpuix/react";

import {
  buildNativeTheme,
  mutedText,
  type ComposerTone,
  type FigureInk,
} from "../../lib/ui/theme";
import { truncateToWidth } from "../../../../utils/truncate";
import { ZoomImage } from "../ZoomImage";
import { PILL_HEIGHT, ROW_HEIGHT, codeLineBox } from "../../lib/ui/tokens";
import {
  composerFieldRows,
  draftIsBlank,
  FIELD_MAX_ROWS,
  fitsOneRow,
} from "../../lib/composer/fieldRows";
import {
  composerFieldBox,
  composerFieldLineStyle,
  composerFieldRow,
} from "../../lib/composer/field";
import {
  paneGap,
  panelBox,
  panelChrome,
  panelGap,
  panelInset,
  type PanelChrome,
} from "../../lib/composer/chrome";
import { PANEL_DEFAULT_VISIBLE } from "../../lib/composer/panelHeight";
import type { BandCursor } from "../../lib/composer/panelCursor";
import {
  isBandMode,
  panelIndex,
  standingTarget,
  windowRows,
  type ComposerMode,
  type PickIntent,
} from "../../lib/composer/mode";
import {
  CONTEXT_RING_LEAD,
  CONTEXT_RING_WIDTH,
  ComposerPill,
  contextFraction,
  contextRing,
} from "./pills";
import { ComposerStatus } from "./rows";
import { ComposerHints } from "./ComposerHints";
import { Marquee } from "../Marquee";
import { extensionOf } from "../../lib/files/extension";
import { ComposerPanelTable, composerPanelShapeOf } from "./panelTable";
import { type Shortcut } from "../../lib/composer/shortcuts";
import { useComposerKeys } from "../../hooks/useComposerKeys";
import { resolve } from "node:path";

export type ComposerPanelRow =
  | {
      kind: "command";
      key: string;
      name: string;
      description?: string;
      icon?: IconName;

      figures?: ComposerRowFigure[];
    }
  | {
      kind: "option";
      key: string;
      label: string;
      caption?: string;

      place?: string;
      description?: string;
      figures?: ComposerRowFigure[];
      tabular?: boolean;
      picked?: boolean;
      icon?: IconName;
    }
  | {
      kind: "theme";
      key: string;
      label: string;
      swatch: ComposerSwatchSpec;
    };

export interface ComposerRowFigure {
  icon?: IconName;

  ink?: FigureInk;

  chip?: boolean;

  glyphColor?: string;

  color?: string;
  text: string;

  kbd?: string[];
}

export interface ComposerSwatchSpec {
  window: string;
  surface: string;
  text: string;
}

export interface ComposerPreviewSpec {
  path: string;
  lines: string[];

  note?: string;

  minLines?: number;
}

export interface ComposerPanelStatusSpec {
  message?: string;
  hints?: Shortcut[];
}

export interface ComposerPanelSpec {
  rows: ComposerPanelRow[];

  placeholder?: string;
  preview?: ComposerPreviewSpec;

  previewNode?: ReactNode;

  cursor?: BandCursor;

  busy?: boolean;

  busyText?: string;
  error?: string;
  emptyText?: string;

  wide?: {
    node: ReactNode;
    onKey?: (event: EventPayload) => boolean;
    height: number;
  };

  height?: number;

  previewRoom?: number;

  maxVisible?: number;

  listWidth?: number;

  status?: ComposerPanelStatusSpec;
  onPick: (row: ComposerPanelRow, intent: PickIntent) => void;

  onKey?: (event: EventPayload) => boolean;

  onDelete?: (row: ComposerPanelRow) => void;

  onOpen?: (row: ComposerPanelRow) => void;

  onEdit?: (row: ComposerPanelRow) => void;
}

export interface ComposerContextSpec {
  used: number;

  total: number;

  reserve?: number;
}

export interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;

  model?: string | null;

  thinking?: string | null;

  context?: ComposerContextSpec | null;

  mode: ComposerMode;
  onMode: (mode: ComposerMode) => void;

  panel?: ComposerPanelSpec;

  isStreaming: boolean;
  onAbort: () => void;

  onFollowUp?: () => void;

  onPaste?: () => void;

  onClear?: () => void;

  onHistory?: () => void;

  onComplete?: () => void;

  tone?: ComposerTone;

  placeholder?: string;
  style?: Partial<StyleDesc>;
}

const META_LABEL_MAX_WIDTH = 420;
const META_LABEL_MAX_CHARS = 64;

function previewLinesOf(
  preview: ComposerPreviewSpec | undefined,
  maxHeightPx: number,
  lineBoxPx: number,
): string[] {
  if (preview === undefined) return [];
  const hasContent = preview.lines.some((line) => line.trim() !== "");
  if (!hasContent) return [];
  const room =
    maxHeightPx -
    (preview.note === undefined || preview.note === "" ? 0 : lineBoxPx);
  return preview.lines.slice(0, Math.max(1, Math.floor(room / lineBoxPx)));
}

const ringBand = (
  background: LinearGradientBackground,
  height: number,
): StyleDesc => ({
  position: "absolute",
  bottom: 0,
  height,
  background,
  pointerEvents: "none",
});

interface ComposerStyles {
  root: StyleDesc;
  box: StyleDesc;

  ring: StyleDesc[] | null;

  panel: PanelChrome;
  fieldRow: StyleDesc;
  metaSlot: StyleDesc;
  metaLabelSlot: StyleDesc;
  metaLabel: StyleDesc;
  field: StyleDesc;
  fieldOneRow: StyleDesc;
}

function composerStyles(
  t: AdwaitaTheme,
  tone: ComposerTone,
  extra?: Partial<StyleDesc>,
  panelHeight?: number,
  ringFraction: number | null = null,
): ComposerStyles {
  const ring =
    ringFraction !== null
      ? contextRing(t.color.functional, ringFraction)
      : null;
  const ringWidth = ring === null ? 0 : CONTEXT_RING_WIDTH;

  const ringInset = t.radius.md + ringWidth;
  const chrome = panelChrome(t);

  const grows = panelHeight !== undefined;
  return {
    root: {
      display: "flex",
      flexDirection: "column",
      flexShrink: 0,
      minWidth: 0,
      position: "relative",
      borderRadius: t.radius.md + ringWidth,
      borderWidth: 0,
      overflow: "hidden",
      backgroundColor: "transparent",

      height: panelHeight,
      minHeight: panelHeight,
      ...extra,
    },

    box:
      ring === null
        ? panelBox(t, tone)
        : { ...panelBox(t, tone), margin: ringWidth },
    ring:
      ring === null
        ? null
        : [
            {
              ...ringBand(ring.lead, ringWidth),
              left: ringInset,
              width: CONTEXT_RING_LEAD,
            },
            {
              ...ringBand(ring.body, ringWidth),
              left: ringInset + CONTEXT_RING_LEAD,
              right: ringInset,
            },
          ],
    fieldRow: composerFieldRow(t),
    metaSlot: {
      display: "flex",
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      alignContent: "center",
      justifyContent: "flex-end",
      alignSelf: "center",

      paddingRight: panelInset(t),
      gap: paneGap(t),
      flexShrink: 1,
      minWidth: 0,
      pointerEvents: "none",
    },

    metaLabelSlot: {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "center",
      height: PILL_HEIGHT,
      flexShrink: 1,
      minWidth: 0,
    },
    metaLabel: {
      fontSize: t.type.caption,
      lineHeight: PILL_HEIGHT,
      fontFamily: t.type.fontFamily,
      color: mutedText(t),
      whiteSpace: "nowrap",
      flexShrink: 1,
      minWidth: 0,
      maxWidth: META_LABEL_MAX_WIDTH,
      userSelect: "none",
    },
    panel: {
      ...chrome,
      fillColumn: { ...chrome.fillColumn, flexGrow: grows ? 1 : 0 },
      splitRow: { ...chrome.splitRow, flexGrow: grows ? 1 : 0 },
    },
    field: composerFieldBox(t),
    fieldOneRow: composerFieldLineStyle(t),
  };
}

interface RowWindow {
  visible: ComposerPanelRow[];
  start: number;
  end: number;
}

interface ComposerPanelProps {
  panel: ComposerPanelSpec;
  win: RowWindow;
  active: number;
  styles: ComposerStyles;
  previewLines: string[];
  onKeyDown: (event: EventPayload) => void;
  panelRef?: (node: PublicInstance | null) => void;
}

function PanelStatus({
  panel,
}: {
  panel: ComposerPanelSpec;
}): JSX.Element | null {
  if (panel.error !== undefined)
    return <ComposerStatus text={panel.error} destructive />;
  if (panel.busy === true)
    return (
      <ComposerStatus text={panel.busyText ?? panel.emptyText ?? "Loading…"} />
    );
  if (panel.rows.length === 0) {
    const line = panel.emptyText ?? "No matches";
    return line === "" ? null : <ComposerStatus text={line} />;
  }
  return null;
}

const PICTURE_BADGE = 24;

const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "ico",
  "tiff",
  "avif",
  "svg",
]);

function imageSourceOf(path: string): string | undefined {
  if (!IMAGE_EXTENSIONS.has(extensionOf(path))) return undefined;
  return resolve(process.cwd(), path);
}

function PanelImagePreview({
  path,
  src,
  styles,
}: {
  path: string;
  src: string;
  styles: ComposerStyles;
}): JSX.Element | null {
  const t = useAdwaita();
  if (!isRenderableImage(src)) return null;
  return (
    <div
      style={{
        ...styles.panel.previewPane,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <ZoomImage
        src={src}
        title={path}
        detail="the file on disk"
        box={{
          width: "100%",
          height: "100%",
          borderRadius: t.radius.md,
        }}
        badge={PICTURE_BADGE}
      />
    </div>
  );
}

function PanelPreview({
  preview,
  lines,
  styles,
}: {
  preview: ComposerPreviewSpec;
  lines: string[];
  styles: ComposerStyles;
}): JSX.Element {
  const t = useAdwaita();
  const src = imageSourceOf(preview.path);
  if (src !== undefined)
    return <PanelImagePreview path={preview.path} src={src} styles={styles} />;

  if (lines.length === 0) {
    const note = preview.note ?? "";
    return (
      <div style={styles.panel.previewPane}>
        {note === "" ? null : (
          <T size="caption" color={mutedText(t)}>
            {note}
          </T>
        )}
      </div>
    );
  }
  const note = preview.note ?? "";
  return (
    <div style={styles.panel.previewPane}>
      {note === "" ? null : (
        <T
          size="caption"
          color={mutedText(t)}
          style={{
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
            marginBottom: panelGap(t),
            userSelect: "none",
          }}
        >
          {note}
        </T>
      )}
      <code
        code={lines.join("\n")}
        path={preview.path}
        showLineNumbers
        theme={buildNativeTheme(t)}
        style={styles.panel.previewCode}
      />
    </div>
  );
}

function ComposerPanel({
  panel,
  win,
  active,
  styles,
  previewLines,
  onKeyDown,
  panelRef,
}: ComposerPanelProps): JSX.Element {
  // Which figure columns the band's rows use at all: a scan over every row, so it
  // rides the rows rather than the paint that happens to show them.
  const shape = useMemo(() => composerPanelShapeOf(panel.rows), [panel.rows]);
  const own = panel.previewNode !== undefined;
  const split = panel.preview !== undefined || own;
  const wide = panel.wide;
  if (wide !== undefined)
    return (
      <div
        style={styles.panel.fillColumn}
        tabIndex={0}
        onKeyDown={onKeyDown}
        ref={panelRef}
      >
        <div
          style={
            panel.height === undefined
              ? { ...styles.panel.widePane, height: wide.height }
              : styles.panel.widePane
          }
        >
          {wide.node}
        </div>
      </div>
    );

  return (
    <div
      style={split ? styles.panel.splitRow : styles.panel.fillColumn}
      tabIndex={0}
      onKeyDown={onKeyDown}
      ref={panelRef}
    >
      <div
        style={
          split ? styles.panel.listPane(panel.listWidth) : styles.panel.column
        }
      >
        <PanelStatus panel={panel} />
        {panel.error === undefined && panel.busy !== true && (
          <ComposerPanelTable
            rows={win.visible}
            shape={shape}
            start={win.start}
            active={active}
            focused={panel.cursor?.held !== true}
            onPick={(row) => panel.onPick(row, "complete")}
          />
        )}
      </div>
      {split && <div style={styles.panel.paneRule} />}
      {split && own && (
        <div style={styles.panel.previewPane}>{panel.previewNode}</div>
      )}
      {split && !own && panel.preview !== undefined && (
        <PanelPreview
          preview={panel.preview}
          lines={previewLines}
          styles={styles}
        />
      )}
    </div>
  );
}

interface ComposerMetaProps {
  model?: string | null;
  thinking?: string | null;
  styles: ComposerStyles;
}

function ComposerMeta(props: ComposerMetaProps): JSX.Element | null {
  const model = props.model ?? "";
  const thinking = props.thinking ?? "";
  if (model.length === 0 && thinking.length === 0) return null;
  return (
    <div style={props.styles.metaSlot}>
      {model.length > 0 ? (
        <div style={props.styles.metaLabelSlot}>
          <text style={props.styles.metaLabel}>
            {truncateToWidth(model, META_LABEL_MAX_CHARS)}
          </text>
        </div>
      ) : null}
      {thinking.length > 0 ? <ComposerPill label={thinking} /> : null}
    </div>
  );
}
function contextRingOf(
  panelOpen: boolean,
  context: ComposerContextSpec | null,
): number | null {
  if (panelOpen === true || context === null) return null;
  return context.total > 0
    ? contextFraction(context.used, context.total, context.reserve ?? 0)
    : null;
}

function panelStateOf(
  mode: ComposerMode,
  panel: ComposerPanelSpec | undefined,
): { panelOpen: boolean; panelFillsBand: boolean } {
  // A band stands over the composer only when it has rows to walk. The draft
  // composer is the composer itself, so it opens no band.
  const panelOpen = isBandMode(mode) && panel !== undefined;
  return {
    panelOpen,
    panelFillsBand: panelOpen && panel?.wide !== undefined,
  };
}

// Which field stands: the draft line, a band's filter line, or a draft composer
// of the target's own. The key changes when the answer changes, so the line that
// arrives is a new one and not the old line wearing a different placeholder.
const fieldKeyOf = (mode: ComposerMode): string => {
  if (mode.kind === "draft") return "field-draft";
  const target = standingTarget(mode);
  if (mode.kind === "compose") return `field-compose-${target ?? ""}`;
  return `field-panel-${target ?? ""}`;
};

const fieldTextOf = (mode: ComposerMode, value: string): string =>
  mode.kind === "draft" ? value : mode.query;

const fieldPlaceholderOf = (
  panel: ComposerPanelSpec | undefined,
  fallback: string | undefined,
): string => panel?.placeholder ?? fallback ?? "Type a message";

function rowWindowOf(
  panel: ComposerPanelSpec | undefined,
  mode: ComposerMode,
  maxVisible: number,
): { win: RowWindow | null; active: number } {
  if (panel === undefined) return { win: null, active: 0 };
  const active = panelIndex(mode, panel.rows.length);
  return { win: windowRows(panel.rows, active, maxVisible), active };
}

function fieldGeometry(
  t: AdwaitaTheme,
  oneRow: boolean,
  fieldText: string,
  styles: ComposerStyles,
): { minRows: number; maxRows: number; style: StyleDesc } {
  return {
    minRows: oneRow ? 1 : composerFieldRows(fieldText),
    maxRows: oneRow ? 1 : FIELD_MAX_ROWS,
    style: oneRow ? styles.fieldOneRow : styles.field,
  };
}

const statusKeyOf = (
  message: string | undefined,
  hints: readonly Shortcut[],
): string =>
  `${message ?? ""}|${hints.map((hint) => `${hint.id}:${hint.desc}`).join("|")}`;

function ComposerStatusBar({
  panel,
  styles,
}: {
  panel: ComposerPanelSpec | undefined;
  styles: ComposerStyles;
}): JSX.Element | null {
  const t = useAdwaita();
  // A draft composer stands no band and still says what its Enter does, so the
  // status row answers a spec, not an open band.
  if (panel === undefined || panel.status === undefined) return null;
  const { message, hints } = panel.status;
  const keys = hints ?? [];
  if (message === undefined && keys.length === 0) return null;
  return (
    <div style={styles.panel.statusBar}>
      <Marquee
        contentKey={statusKeyOf(message, keys)}
        style={styles.panel.statusMarquee}
      >
        <div style={styles.panel.statusContent}>
          {message !== undefined ? (
            <T
              size="caption"
              color={mutedText(t)}
              style={{ flexShrink: 0, whiteSpace: "nowrap" }}
            >
              {message}
            </T>
          ) : null}
          {keys.length > 0 ? <ComposerHints hints={keys} /> : null}
        </div>
      </Marquee>
    </div>
  );
}

function ComposerField(props: {
  t: AdwaitaTheme;
  styles: ComposerStyles;
  fieldText: string;
  fieldKey: string;
  placeholder: string;
  panelOpen: boolean;
  model?: string | null;
  thinking?: string | null;
  onText: (next: string) => void;
  onSubmit: (value: string) => void;
  onFieldKey: (event: EventPayload) => void;
  captureField: (node: PublicInstance | null) => void;
  pickActive: (intent: PickIntent) => void;
}): JSX.Element {
  const { styles, t } = props;
  const oneRow = fitsOneRow(props.fieldText);
  const geometry = fieldGeometry(t, oneRow, props.fieldText, styles);
  const showMeta = props.panelOpen === false && draftIsBlank(props.fieldText);
  return (
    <div style={styles.fieldRow}>
      <textarea
        key={props.fieldKey}
        value={props.fieldText}
        autoFocus
        ref={props.captureField}
        placeholder={props.placeholder}
        minRows={geometry.minRows}
        maxRows={geometry.maxRows}
        theme={buildNativeTheme(t)}
        onChange={(e) => props.onText(e.value ?? "")}
        onSubmit={(e) => {
          if (props.panelOpen) {
            props.pickActive("commit");
            return;
          }
          props.onSubmit(e.value ?? "");
        }}
        onKeyDown={(event) => void props.onFieldKey(event)}
        style={geometry.style}
      />
      {showMeta && (
        <ComposerMeta
          model={props.model}
          thinking={props.thinking}
          styles={styles}
        />
      )}
    </div>
  );
}

function ComposerLayout(props: {
  wide: boolean;
  panelOpen: boolean;
  panel: ComposerPanelSpec | undefined;
  win: RowWindow | null;
  active: number;
  previewLines: string[];
  styles: ComposerStyles;
  statusBar: JSX.Element | null;
  field: JSX.Element;
  onListKey: (event: EventPayload) => void;
  capturePanel: (node: PublicInstance | null) => void;
}): JSX.Element {
  const { styles, panel, win } = props;
  const list =
    panel === undefined || win === null ? null : (
      <ComposerPanel
        panel={panel}
        win={win}
        active={props.active}
        styles={styles}
        previewLines={props.previewLines}
        onKeyDown={props.onListKey}
        panelRef={props.capturePanel}
      />
    );
  if (props.wide && list !== null)
    return (
      <div style={styles.root}>
        <div style={styles.box}>
          {list}
          {props.statusBar}
        </div>
      </div>
    );
  return (
    <div style={styles.root}>
      {styles.ring?.map((plate, index) => <div key={index} style={plate} />)}
      <div style={styles.box}>
        {props.field}
        {props.panelOpen && list}
        {props.statusBar}
      </div>
    </div>
  );
}

export function Composer(props: ComposerProps): JSX.Element {
  const t = useAdwaita();
  const { mode, panel } = props;
  const { panelOpen, panelFillsBand } = panelStateOf(mode, panel);

  // The band's whole sheet: its box, the panel's chrome, the field, the status
  // row, and the gradient of the context ring. Only these five things move it, so
  // a paint that moved none of them — a streaming answer redrawing the log —
  // takes the sheet it already had back instead of building another one.
  const tone = props.tone ?? "idle";
  const ring = contextRingOf(panelOpen, props.context ?? null);
  const styles = useMemo(
    () => composerStyles(t, tone, props.style, panel?.height, ring),
    [t, tone, props.style, panel?.height, ring],
  );
  const maxVisible = panel?.maxVisible ?? PANEL_DEFAULT_VISIBLE;
  const { win, active } = rowWindowOf(panel, mode, maxVisible);

  const keys = useComposerKeys({
    mode,
    panel,
    panelOpen,
    panelFillsBand,
    value: props.value,
    isStreaming: props.isStreaming,
    onChange: props.onChange,
    onMode: props.onMode,
    onAbort: props.onAbort,
    onFollowUp: props.onFollowUp,
    onHistory: props.onHistory,
    onClear: props.onClear,
    onPaste: props.onPaste,
    onComplete: props.onComplete,
  });

  return (
    <ComposerLayout
      wide={panelFillsBand}
      panelOpen={panelOpen}
      panel={panel}
      win={win}
      active={active}
      previewLines={
        panelFillsBand
          ? []
          : previewLinesOf(
              panel?.preview,
              panel?.previewRoom ?? maxVisible * ROW_HEIGHT,
              codeLineBox(t),
            )
      }
      styles={styles}
      statusBar={<ComposerStatusBar panel={panel} styles={styles} />}
      field={
        <ComposerField
          t={t}
          styles={styles}
          fieldKey={fieldKeyOf(mode)}
          fieldText={fieldTextOf(mode, props.value)}
          placeholder={fieldPlaceholderOf(panel, props.placeholder)}
          panelOpen={panelOpen}
          model={props.model}
          thinking={props.thinking}
          onText={keys.onText}
          onSubmit={props.onSubmit}
          onFieldKey={keys.onFieldKey}
          captureField={keys.captureField}
          pickActive={keys.pickActive}
        />
      }
      onListKey={keys.onListKey}
      capturePanel={keys.capturePanel}
    />
  );
}
