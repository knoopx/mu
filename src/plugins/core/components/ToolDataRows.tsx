import { memo, type JSX } from "react";
import type { StyleDesc } from "@gpuix/react";
import {
  Badge,
  Icon,
  Skeleton,
  T,
  codePalette,
  useAdwaita,
  type AdwaitaTheme,
  type BadgeVariant,
  type DiffToken,
  type IconName,
} from "adwaita-gpuix";

import type { ToolTranscriptItem } from "../lib/agent/transcriptState";
import { firstLine } from "../../../utils/truncate";
import { FileLink } from "./FileLink";
import { ToolStateLine } from "./ToolStateLine";
import { useSourceTokens } from "../hooks/useSourceTokens";
import {
  codeLinesOf,
  type CodeLine,
  type CodeLines,
  type SourceRowTokens,
} from "../lib/syntax/sourceRows";
import { chipGlyphOf } from "../lib/ui/toolChipIcons";
import { mutedText, withAlpha } from "../lib/ui/theme";
import {
  FIGURE_DETAIL,
  FIGURE_LEAD,
  METER_RULE_HEIGHT,
  METER_RULE_RADIUS,
  METER_TRACK_WIDTH,
  MARKER_GLYPH,
  ROW_DETAIL,
  ROW_LEAD,
  figureDetailBox,
  figureLeadBox,
  monoTextWidth,
  plainWeight,
  rowDetailBox,
  rowLeadBox,
  titleWeight,
  TOOL_CHIP_FIGURE,
  TOOL_CHIP_LABEL,
  emphasisWeight,
  lineBox,
  toolChipGlyph,
} from "../lib/ui/tokens";
import {
  toolBodyColumn,
  toolEllipsis,
  toolGapColumn,
  toolGrow,
  toolLine,
  toolMonoOneLine,
  toolOneLine,
  toolText,
} from "../lib/ui/toolRows";
import {
  figureColumnsOf,
  meterFill,
  toolBadgeVariant,
  toolBodyStack,
  toolChip,
  toolChipLine,
  toolDataRow,
  ROW_COVER,
  toolBadgeInLead,
  toolFigureRow,
  toolFigureStack,
  toolLeadLine,
  type ToolRowFile,
  toolFigureSlot,
  toolIdInk,
  toolIdText,
  toolKeyColumn,
  toolRowListColumn,
  toolStatusIcon,
  toolStatusTone,
  toolToneColor,
  type ToolPaintRow,
  type ToolPaintSection,
  type ToolRowCell,
  type ToolRowCover,
  type ToolRowFigure,
  type ToolRowFigureColumns,
  type ToolRowMeter,
  type ToolRowTone,
} from "../lib/ui/toolRowPaint";

export function ToolHeaderChips({
  cells,
}: {
  cells: readonly ToolRowCell[];
}): JSX.Element | null {
  const t = useAdwaita();
  const shown = cells.filter((cell) => cell.value !== "");
  if (shown.length === 0) return null;

  return (
    <div
      style={{
        ...toolChipLine(t),
        flexWrap: "nowrap",
        flexShrink: 1,
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      {shown.map((cell) => {
        const glyph = chipGlyphOf(cell.label);
        return (
          <div key={`${cell.label}/${cell.value}`} style={toolChip(t)}>
            {glyph === null ? (
              <T
                size={TOOL_CHIP_LABEL}
                color={mutedText(t)}
                style={{ flexShrink: 0 }}
              >
                {cell.label}
              </T>
            ) : (
              <Icon
                name={glyph}
                size={toolChipGlyph(t)}
                color={mutedText(t)}
                style={{ flexShrink: 0 }}
              />
            )}
            <T
              size={TOOL_CHIP_FIGURE}
              color={t.color.text.primary}
              style={{ flexShrink: 0, fontFamily: t.type.fontFamilyMono }}
            >
              {cell.value}
            </T>
          </div>
        );
      })}
    </div>
  );
}

function ToolMeterBar({
  meter,
  color,
}: {
  meter: ToolRowMeter;
  color: string;
}): JSX.Element | null {
  const t = useAdwaita();
  const width = meterFill(meter);
  if (width === 0) return null;

  return (
    <div
      style={{
        width: METER_TRACK_WIDTH,
        height: lineBox(t, "micro"),
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          height: METER_RULE_HEIGHT,
          borderRadius: METER_RULE_RADIUS,

          backgroundColor: t.color.divider.default,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width,
            height: METER_RULE_HEIGHT,
            borderRadius: METER_RULE_RADIUS,
            backgroundColor: color,
            flexShrink: 0,
          }}
        />
      </div>
    </div>
  );
}

const toolFigureText = (t: AdwaitaTheme): StyleDesc => ({
  fontFamily: t.type.fontFamilyMono,
  flexShrink: 0,

  ...toolEllipsis,
});

function SourceLine({
  runs,
  size,
  plain,
  lineHeight,
  indent = 0,
  weight,
}: {
  runs: readonly DiffToken[];
  size: "caption" | "micro";
  plain: string;
  lineHeight: number;
  indent?: number;
  weight?: number;
}): JSX.Element {
  const t = useAdwaita();
  const palette = codePalette(t);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        ...toolGrow,
        lineHeight,
        ...(indent === 0 ? {} : { paddingLeft: indent }),
      }}
    >
      {runs.map((token, at) => (
        <T
          key={at}
          size={size}
          {...(weight === undefined ? {} : { weight })}
          color={token.kind === "plain" ? plain : palette[token.kind]}
          style={{
            fontFamily: t.type.fontFamilyMono,
            whiteSpace: "nowrap",
            lineHeight,

            flexShrink: at === runs.length - 1 ? 1 : 0,
            minWidth: 0,
          }}
        >
          {token.text}
        </T>
      ))}
    </div>
  );
}

const painted = (line: CodeLine | undefined): line is CodeLine =>
  line !== undefined && line.runs.length > 0;

function ToolRowBody({
  primary,
  secondary,
  members,
  file,
  code,
  badge = "",
  variants = {},
  badgeInLead = false,
  linkable = true,
  emphasise = true,
  muted = false,
}: {
  primary: string;
  secondary: string;
  members: readonly string[];

  file?: ToolRowFile;

  badge?: string;

  variants?: Readonly<Record<string, BadgeVariant>>;

  badgeInLead?: boolean;

  linkable?: boolean;

  emphasise?: boolean;

  muted?: boolean;

  code?: CodeLines | null;
}): JSX.Element {
  const t = useAdwaita();

  const link =
    linkable && file !== undefined && file.path !== "" ? file : undefined;
  const lead = emphasise ? emphasisWeight(t) : plainWeight(t);

  const leadBox: StyleDesc = { ...toolOneLine, lineHeight: rowLeadBox(t) };
  const detailBox: StyleDesc = {
    ...toolMonoOneLine(t),
    lineHeight: rowDetailBox(t),
  };

  const head =
    link !== undefined && link.on === "primary" && primary !== "" ? (
      <FileLink
        text={primary}
        file={link}
        size={ROW_LEAD}
        weight={lead}
        color={muted ? mutedText(t) : t.color.text.primary}
        style={leadBox}
      />
    ) : painted(code?.lead) ? (
      <SourceLine
        runs={code.lead.runs}
        size={ROW_LEAD}
        plain={muted ? mutedText(t) : t.color.text.primary}
        lineHeight={rowLeadBox(t)}
        indent={monoTextWidth(t, code.lead.indent, t.type[ROW_LEAD])}
        weight={lead}
      />
    ) : (
      <T
        size={ROW_LEAD}
        weight={lead}
        color={primary === "" || muted ? mutedText(t) : t.color.text.primary}
        style={leadBox}
      >
        {primary === "" ? "—" : primary}
      </T>
    );

  const tail =
    secondary === "" ? null : link !== undefined && link.on !== "primary" ? (
      <FileLink
        text={secondary}
        file={link}
        size={ROW_DETAIL}
        color={mutedText(t)}
        style={detailBox}
      />
    ) : (
      <T size={ROW_DETAIL} color={mutedText(t)} style={detailBox}>
        {secondary}
      </T>
    );

  // A badge that names the row rather than measures it stands with the row's own
  // words, and keeps the neutral tint: the row's tone is its move, not its name.
  const leadLine =
    badgeInLead && badge !== "" ? (
      <div style={toolLeadLine(t)}>
        {head}
        <Badge size="sm" variant={toolBadgeVariant(badge, variants, "neutral")}>
          {badge}
        </Badge>
      </div>
    ) : (
      head
    );

  const lines = (
    <>
      {leadLine}
      {tail}
    </>
  );

  if (members.length === 0) return <div style={toolBodyColumn}>{lines}</div>;

  return (
    <div style={toolBodyColumn}>
      <div style={toolBodyColumn}>{lines}</div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 0,
          flexGrow: 1,
          flexBasis: 0,
          minWidth: 0,
          pointerEvents: "none",
        }}
      >
        {members.map((member, at) => {
          const line = code?.members[at];
          if (!painted(line))
            return (
              <T
                key={`${member}-${String(at)}`}
                size={ROW_DETAIL}
                color={mutedText(t)}
                style={detailBox}
              >
                {member}
              </T>
            );

          return (
            <SourceLine
              key={`${member}-${String(at)}`}
              runs={line.runs}
              size={ROW_DETAIL}
              plain={mutedText(t)}
              lineHeight={rowDetailBox(t)}
              indent={monoTextWidth(t, line.indent, t.type[ROW_DETAIL])}
            />
          );
        })}
      </div>
    </div>
  );
}

function ToolFigureStack({
  figure,
  tone,
}: {
  figure: ToolRowFigure;
  tone: ToolRowTone;
}): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={toolFigureStack()}>
      <T
        size={FIGURE_LEAD}
        color={t.color.text.primary}
        style={{
          ...toolFigureText(t),
          lineHeight: figureLeadBox(t),
          flexGrow: 0,
        }}
      >
        {figure.lead}
      </T>
      {figure.detail === "" ? null : (
        <T
          size={FIGURE_DETAIL}
          color={toolToneColor(t, tone)}
          style={{
            ...toolFigureText(t),
            lineHeight: figureDetailBox(t),
            flexGrow: 0,
          }}
        >
          {figure.detail}
        </T>
      )}
    </div>
  );
}

function ToolRowFigures({
  row,
  columns,
  variants,
  lines = 1,
}: {
  row: ToolPaintRow;
  columns: ToolRowFigureColumns;
  variants: Readonly<Record<string, BadgeVariant>>;

  lines?: number;
}): JSX.Element | null {
  const t = useAdwaita();
  const figure =
    row.figure === null || row.figure === undefined ? null : row.figure;
  if (
    columns.meter === 0 &&
    columns.trailing === 0 &&
    columns.badge === 0 &&
    columns.figure === 0
  ) {
    return null;
  }
  const badge = row.badge.trim();
  const trailing = row.trailing ?? "";
  const meter = row.meter;

  // The figures stand on the middle of the row's words, so they span as much
  // height as those words take: one line, or a lead line over a detail line. A
  // figure stack states its own two lines, larger than the words beside it.
  const words = rowLeadBox(t) + (lines >= 2 ? rowDetailBox(t) : 0);
  const stack =
    figure === null
      ? 0
      : figureLeadBox(t) + (figure.detail === "" ? 0 : figureDetailBox(t));
  const height = Math.max(words, stack);

  return (
    <div style={toolFigureRow(t, height)}>
      {columns.badge === 0 ? null : (
        <div style={toolFigureSlot(columns.badge, "end")}>
          {badge === "" ? null : (
            <Badge
              size="sm"
              variant={toolBadgeVariant(badge, variants, row.tone ?? "neutral")}
            >
              {badge}
            </Badge>
          )}
        </div>
      )}
      {columns.meter === 0 ? null : (
        <div style={toolFigureSlot(columns.meter, "start")}>
          {meter === null || meter === undefined ? null : (
            <ToolMeterBar
              meter={meter}
              color={toolToneColor(t, row.tone ?? "neutral")}
            />
          )}
        </div>
      )}
      {columns.trailing === 0 ? null : (
        <div style={toolFigureSlot(columns.trailing, "end")}>
          {trailing === "" ? null : (
            <T size="micro" color={mutedText(t)} style={toolFigureText(t)}>
              {trailing}
            </T>
          )}
        </div>
      )}
      {columns.figure === 0 || figure === null ? null : (
        <div style={toolFigureSlot(columns.figure, "end")}>
          <ToolFigureStack figure={figure} tone={row.tone ?? "neutral"} />
        </div>
      )}
    </div>
  );
}

function RowCover({
  cover,
  color,
}: {
  cover?: ToolRowCover;
  color: string;
}): JSX.Element {
  const t = useAdwaita();
  const src = cover?.src ?? "";
  const mark = cover?.mark ?? "";
  const side = cover?.size ?? ROW_COVER;

  // A mark is cut round, a photograph keeps the card's corner.
  const radius = cover?.shape === "disc" ? side / 2 : t.radius.sm;

  const box: StyleDesc = {
    width: side,
    height: side,
    flexShrink: 0,
    borderRadius: radius,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };

  if (src !== "")
    return (
      <img
        src={src}
        alt=""
        objectFit="cover"
        style={{ ...box, backgroundColor: withAlpha(color, 0.12) }}
      />
    );

  return (
    <div style={{ ...box, backgroundColor: withAlpha(color, 0.12) }}>
      {mark === "" ? (
        <Icon name={cover?.glyph ?? "sell"} size={side / 2} color={color} />
      ) : (
        <T
          size="caption"
          weight={titleWeight(t)}
          color={color}
          style={{ lineHeight: side }}
        >
          {mark}
        </T>
      )}
    </div>
  );
}

function ToolDataRow({
  row,
  first,
  columns,
  variants = {},
  pressable = true,
  links = true,
  emphasise = true,
  tokens = {},
}: {
  row: ToolPaintRow;
  first: boolean;
  columns: ToolRowFigureColumns;
  variants?: Readonly<Record<string, BadgeVariant>>;
  pressable?: boolean;

  links?: boolean;

  emphasise?: boolean;

  tokens?: SourceRowTokens;
}): JSX.Element {
  const t = useAdwaita();
  const members = row.members ?? [];

  const code =
    row.source === undefined
      ? null
      : codeLinesOf(tokens[row.key], row.source.at);
  const linkable =
    links && row.file !== undefined && (row.file.path ?? "") !== "";

  const responds = pressable || linkable;
  const multiline = members.length > 0 || (row.secondary ?? "").trim() !== "";

  return (
    <div
      style={{
        ...toolDataRow(t, first, responds),

        alignItems:
          !multiline || row.figureAnchor === "row" ? "center" : "flex-start",
      }}
    >
      {columns.cover === 0 ? null : (
        <RowCover
          cover={row.cover}
          color={toolToneColor(t, row.tone ?? "neutral")}
        />
      )}
      {columns.id === 0 ? null : (
        <div style={toolKeyColumn(columns.id)}>
          <T
            size="caption"
            color={mutedText(t)}
            style={{ ...toolIdInk(t), lineHeight: rowLeadBox(t) }}
          >
            {toolIdText(row.id ?? "")}
          </T>
        </div>
      )}
      <ToolRowBody
        primary={row.primary}
        secondary={row.secondary}
        members={members}
        file={row.file}
        badge={row.badge}
        variants={variants}
        badgeInLead={toolBadgeInLead(row)}
        linkable={linkable}
        emphasise={emphasise}
        muted={row.primaryMuted === true}
        code={code}
      />
      <ToolRowFigures
        row={row}
        columns={columns}
        variants={variants}
        lines={multiline ? 2 : 1}
      />
    </div>
  );
}

export function ToolUnknownResult({
  item,
  tool,
}: {
  item: ToolTranscriptItem;
  tool: string;
}): JSX.Element {
  const t = useAdwaita();
  const line = firstLine(item.output);
  const note =
    item.status === "error" ? (
      <ToolStateNote
        icon="cancel"
        tone="bad"
        text={line === "" ? `${tool} failed` : line}
      />
    ) : (
      <ToolStateNote icon="info" text={line} />
    );

  return <div style={toolBodyStack(t)}>{note}</div>;
}

export function ToolStateNote({
  icon,
  text,
  tone = "neutral",
}: {
  icon: IconName;
  text: string;
  tone?: ToolRowTone;
}): JSX.Element | null {
  const t = useAdwaita();
  if (text === "") return null;
  return (
    <ToolStateLine icon={icon} color={toolToneColor(t, tone)} text={text} />
  );
}

function ToolSectionHead({ text }: { text: string }): JSX.Element | null {
  const t = useAdwaita();
  if (text === "") return null;
  return (
    <div style={{ ...toolLine(t), paddingTop: t.space.sm }}>
      <T
        size="caption"
        color={mutedText(t)}
        weight={emphasisWeight(t)}
        style={toolText(t)}
      >
        {text}
      </T>
    </div>
  );
}

export const ToolRowList = memo(function ToolRowList({
  rows,
  variants = {},
  pressable = true,
  links = true,
  emphasise = true,
  columns,
}: {
  rows: readonly ToolPaintRow[];
  variants?: Readonly<Record<string, BadgeVariant>>;
  pressable?: boolean;

  links?: boolean;

  emphasise?: boolean;

  columns?: ToolRowFigureColumns;
}): JSX.Element {
  const t = useAdwaita();
  const cols = columns ?? figureColumnsOf(rows, t);

  const tokens = useSourceTokens(rows);
  return (
    <div style={toolRowListColumn()}>
      {rows.map((row, index) => (
        <ToolDataRow
          key={`${row.key}-${String(index)}`}
          row={row}
          first={index === 0}
          columns={cols}
          variants={variants}
          pressable={pressable}
          links={links}
          emphasise={emphasise}
          tokens={tokens}
        />
      ))}
    </div>
  );
});

export function ToolSections({
  sections,
  variants = {},
  pressable = false,
  links = true,
  emphasise = true,
}: {
  sections: readonly ToolPaintSection[];
  variants?: Readonly<Record<string, BadgeVariant>>;
  pressable?: boolean;
  links?: boolean;
  emphasise?: boolean;
}): JSX.Element[] {
  const t = useAdwaita();

  const columns = figureColumnsOf(
    sections.flatMap((section) => [...section.rows]),
    t,
  );
  return sections.map((section, index) => (
    <div
      key={`${section.title || "rows"}-${String(index)}`}
      style={toolBodyStack(t)}
    >
      <ToolSectionHead text={section.title} />
      <ToolRowList
        rows={section.rows}
        variants={variants}
        pressable={pressable}
        links={links}
        emphasise={emphasise}
        columns={columns}
      />
    </div>
  ));
}

export function ToolStatusNote({
  status,
  note,
  tones = {},
  icons = {},
}: {
  status: string;
  note: string;
  tones?: Readonly<Record<string, ToolRowTone>>;
  icons?: Readonly<Record<string, IconName>>;
}): JSX.Element | null {
  return (
    <ToolStateNote
      icon={toolStatusIcon(status, icons)}
      tone={toolStatusTone(status, tones)}
      text={note}
    />
  );
}

const SKELETON_CHIP_GLYPHS = [6, 8, 6] as const;
const SKELETON_KEY_GLYPHS = 6;
const SKELETON_BODY_GLYPHS = 18;

export function ToolRunning({ rows = 3 }: { rows?: number }): JSX.Element {
  const t: AdwaitaTheme = useAdwaita();
  return (
    <div style={toolGapColumn(t)}>
      <div style={{ ...toolLine(t), gap: t.space.xs, flexWrap: "wrap" }}>
        {SKELETON_CHIP_GLYPHS.map((chars, i) => (
          <Skeleton
            key={i}
            width={MARKER_GLYPH * chars}
            height={t.type.micro}
          />
        ))}
      </div>
      {[...Array(rows).keys()].map((i) => (
        <div key={i} style={{ ...toolLine(t), pointerEvents: "none" }}>
          <Skeleton
            width={MARKER_GLYPH * SKELETON_KEY_GLYPHS}
            height={t.type.caption}
          />
          <Skeleton
            width={MARKER_GLYPH * SKELETON_BODY_GLYPHS}
            height={t.type.caption}
          />
        </div>
      ))}
    </div>
  );
}
