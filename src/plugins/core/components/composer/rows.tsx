import type { JSX, ReactNode } from "react";
import {
  Icon,
  KbdBinding,
  useAdwaita,
  type AdwaitaTheme,
  type IconName,
} from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import { centerRow } from "../../lib/ui/layout";
import { figureInk, mutedText } from "../../lib/ui/theme";
import { rowChip } from "../../lib/ui/chips";
import { panelInset, panelRowPlate } from "../../lib/composer/chrome";
import {
  INLINE_GLYPH,
  ROW_HEIGHT,
  figureGap,
  glyphForText,
  lineBox,
  lineBoxAt,
} from "../../lib/ui/tokens";
import { Marquee } from "../Marquee";
import type { ComposerPanelRow, ComposerRowFigure } from "./Composer";

const rowFrame = (
  t: AdwaitaTheme,
  active: boolean,
  focused: boolean,
  height: number,
): StyleDesc => ({
  ...centerRow(t.space.sm, { height, flexShrink: 0, overflow: "hidden" }),
  ...panelRowPlate(t, active, focused),
});

const label = (t: AdwaitaTheme, dimmed = false): StyleDesc => ({
  fontSize: t.type.caption,
  fontFamily: t.type.fontFamily,
  color: dimmed ? mutedText(t) : t.color.text.primary,
  userSelect: "none",
  whiteSpace: "nowrap",
});

const meta = (t: AdwaitaTheme): StyleDesc => ({
  fontSize: t.type.caption,
  fontFamily: t.type.fontFamily,
  color: mutedText(t),
  userSelect: "none",
  whiteSpace: "nowrap",
});

const truncate = (t: AdwaitaTheme): StyleDesc => ({
  flexShrink: 1,
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
});

function optionRowHeight(t: AdwaitaTheme, hasCaption: boolean): number {
  if (!hasCaption) return ROW_HEIGHT;
  return Math.ceil(lineBox(t, "caption") * 2 + t.space.xs);
}

export function composerPanelRowHeight(
  t: AdwaitaTheme,
  row: ComposerPanelRow,
): number {
  if (row.kind !== "option") return ROW_HEIGHT;
  return optionRowHeight(
    t,
    row.caption !== undefined && row.caption !== row.label,
  );
}

function RowIcon({
  t,
  icon,
  active,
}: {
  t: AdwaitaTheme;
  icon: IconName;
  active: boolean;
}): JSX.Element {
  return (
    <Icon
      name={icon}
      size={INLINE_GLYPH}
      color={active ? t.color.accent.base : mutedText(t)}
      style={{ flexShrink: 0 }}
    />
  );
}

export function ComposerRow({
  icon,
  gutter,
  active,
  focused = true,
  height = ROW_HEIGHT,
  onClick,
  children,
}: {
  icon?: IconName;

  gutter?: ReactNode;
  active: boolean;

  focused?: boolean;

  height?: number;

  /** The row answers a click, and nothing else: the pointer moving over it never moves the panel's cursor. */
  onClick: () => void;
  children: ReactNode;
}): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={rowFrame(t, active, focused, height)} onClick={onClick}>
      {gutter !== undefined ? <div style={gutterSlot(t)}>{gutter}</div> : null}
      {icon !== undefined && <RowIcon t={t} icon={icon} active={active} />}
      {children}
    </div>
  );
}

const gutterSlot = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  flexShrink: 0,
  gap: t.space.sm,
  pointerEvents: "none",
});

const textColumn = (t: AdwaitaTheme, fluid = true): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",

  flexGrow: fluid ? 1 : 0,
  flexShrink: 1,
  minWidth: 0,
  gap: t.space.xs,
});

const placeLine = (t: AdwaitaTheme): StyleDesc => ({
  ...meta(t),
  ...truncate(t),
  flexGrow: 1,
  lineHeight: lineBox(t, "caption"),
});

const rowLine = (t: AdwaitaTheme, size: number, lines: number): StyleDesc => ({
  flexShrink: 0,
  minWidth: 0,
  maxWidth: "100%",
  lineHeight: lineBoxAt(t, "caption", size),
  lineClamp: lines,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

const wholeLine = (t: AdwaitaTheme): StyleDesc => ({
  flexShrink: 0,
  lineHeight: lineBoxAt(t, "caption", t.type.caption),
});

const marqueeSlot = (): StyleDesc => ({ width: "100%", minWidth: 0 });

const figureGroup = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: figureGap(t),
  flexShrink: 0,
  pointerEvents: "none",
});

const figureCell = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: figureGlyphGap(t),
  flexShrink: 0,
});

const figureGlyph = (t: AdwaitaTheme): number => glyphForText(t.type.caption);

const figureGlyphGap = (t: AdwaitaTheme): number => t.space.xs;

const figureText = (t: AdwaitaTheme, ink: string): StyleDesc => ({
  fontSize: t.type.caption,
  fontFamily: t.type.fontFamilyMono,
  color: ink,
  whiteSpace: "nowrap",
  userSelect: "none",
  flexShrink: 0,
});

const figureChip = (t: AdwaitaTheme): StyleDesc => ({
  ...figureCell(t),
  ...rowChip(t),
});

function RowFigures({
  t,
  figures,
  dimmed,
}: {
  t: AdwaitaTheme;
  figures: readonly ComposerRowFigure[];
  dimmed: boolean;
}): JSX.Element {
  const glyph = figureGlyph(t);
  return (
    <div style={figureGroup(t)}>
      {figures.map((figure, off) => {
        const ink = figure.color ?? figureInk(t, figure.ink, dimmed);
        const mark = dimmed ? ink : (figure.glyphColor ?? ink);

        if (figure.kbd !== undefined)
          return <KbdBinding key={`figure-${off}`} binding={figure.kbd} />;
        return (
          <div
            key={`figure-${off}`}
            style={figure.chip === true ? figureChip(t) : figureCell(t)}
          >
            {figure.icon === undefined ? null : (
              <Icon
                name={figure.icon}
                size={glyph}
                color={mark}
                style={{ flexShrink: 0, userSelect: "none" }}
              />
            )}
            {figure.text === "" ? null : (
              <text style={figureText(t, ink)}>{figure.text}</text>
            )}
          </div>
        );
      })}
    </div>
  );
}

const ageColumn = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  flexShrink: 0,
  pointerEvents: "none",
});

export interface ComposerOptionRowProps {
  label: string;

  caption?: string;

  place?: string;

  description?: string;

  figures?: ComposerRowFigure[];

  trailing?: ReactNode;
  icon?: IconName;

  gutter?: ReactNode;

  labelScrolls?: boolean;

  tabular?: boolean;

  picked: boolean;

  dimmed?: boolean;

  checkColumn?: boolean;
  active: boolean;

  focused?: boolean;
  onClick: () => void;
}

export function ComposerOptionRow(props: ComposerOptionRowProps): JSX.Element {
  const t = useAdwaita();
  const showMeta =
    props.description !== undefined && props.description !== props.label;
  const caption =
    props.caption !== undefined && props.caption !== props.label
      ? props.caption
      : undefined;
  return (
    <ComposerRow
      active={props.active}
      focused={props.focused !== false}
      height={optionRowHeight(t, caption !== undefined)}
      icon={props.icon}
      gutter={props.gutter}
      onClick={props.onClick}
    >
      <div
        style={textColumn(t, props.place === undefined || props.place === "")}
      >
        {props.labelScrolls === true ? (
          <Marquee contentKey={props.label} style={marqueeSlot()}>
            <text
              style={{
                ...label(t, props.dimmed === true),
                ...wholeLine(t),
              }}
            >
              {props.label}
            </text>
          </Marquee>
        ) : (
          <text
            style={{
              ...label(t, props.dimmed === true),
              ...rowLine(t, t.type.caption, 1),
            }}
          >
            {props.label}
          </text>
        )}
        {caption !== undefined && (
          <text
            style={{
              ...meta(t),
              ...rowLine(t, t.type.caption, 1),
              ...truncate(t),
              width: "100%",
            }}
          >
            {caption}
          </text>
        )}
      </div>
      {props.place === undefined || props.place === "" ? null : (
        <text style={placeLine(t)}>{props.place}</text>
      )}
      {props.figures !== undefined && props.figures.length > 0 ? (
        <RowFigures
          t={t}
          figures={props.figures}
          dimmed={props.dimmed === true}
        />
      ) : null}
      {props.trailing !== undefined
        ? props.trailing
        : showMeta &&
          (props.tabular === true ? (
            <div style={ageColumn(t)}>
              <text
                style={{
                  ...meta(t),
                  ...rowLine(t, t.type.caption, 1),
                  fontFamily: t.type.fontFamilyMono,
                  width: "100%",
                  textAlign: "right",
                }}
              >
                {props.description}
              </text>
            </div>
          ) : (
            <text
              style={{
                ...meta(t),
                ...truncate(t),
                lineHeight: lineBox(t, "caption"),
                textAlign: "right",
              }}
            >
              {props.description}
            </text>
          ))}
      {props.picked ? (
        <Icon
          name="check"
          size={INLINE_GLYPH}
          color={t.color.accent.base}
          style={{ flexShrink: 0 }}
        />
      ) : props.checkColumn === true ? (
        <div
          style={{
            width: INLINE_GLYPH,
            height: INLINE_GLYPH,
            flexShrink: 0,
            pointerEvents: "none",
          }}
        />
      ) : null}
    </ComposerRow>
  );
}

export function ComposerStatus(props: {
  text: string;
  destructive?: boolean;
}): JSX.Element {
  const t = useAdwaita();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        height: ROW_HEIGHT,
        paddingLeft: panelInset(t),
        paddingRight: panelInset(t),
        userSelect: "none",
      }}
    >
      <text
        style={{
          fontSize: t.type.caption,
          fontFamily: t.type.fontFamily,
          color:
            props.destructive === true
              ? t.color.functional.destructive
              : mutedText(t),
        }}
      >
        {props.text}
      </text>
    </div>
  );
}
