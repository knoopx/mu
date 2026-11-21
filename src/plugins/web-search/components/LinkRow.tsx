import { Skeleton, T, useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import { useState, type JSX } from "react";
import type { StyleDesc } from "@gpuix/react";

import {
  mutedText,
  rowActiveFill,
  rowHoverFill,
} from "../../core/lib/ui/theme";
import { emphasisWeight, ROW_LEAD } from "../../core/lib/ui/tokens";
import {
  toolBodyColumn,
  toolCell,
  toolColumn,
  toolGrow,
  toolLine,
} from "../../core/lib/ui/toolRows";
import { openExternal } from "../../../window/openLink";

function rowShell(t: AdwaitaTheme): StyleDesc {
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: t.space.md,
    paddingTop: t.space.sm,
    paddingBottom: t.space.sm,
    marginLeft: -t.space.sm,
    marginRight: -t.space.sm,
    paddingLeft: t.space.sm,
    paddingRight: t.space.sm,
    minWidth: 0,
    flexShrink: 0,
  };
}

function linkRowStyle(t: AdwaitaTheme): StyleDesc {
  return {
    ...rowShell(t),
    borderRadius: t.radius.sm,
    cursor: "pointer",
    hover: { backgroundColor: rowHoverFill(t) },
    active: { backgroundColor: rowActiveFill(t) },
  };
}

function rankColumn(t: AdwaitaTheme): StyleDesc {
  return {
    width: t.space.lg,
    flexShrink: 0,
    fontFamily: t.type.fontFamilyMono,
    pointerEvents: "none",
  };
}

function lineText(color: string): StyleDesc {
  return { ...toolGrow, color };
}

export interface LinkRowProps {
  rank: number;
  title: string;

  meta: string;
  url: string;
  first: boolean;
}

export function LinkRow({
  rank,
  title,
  meta,
  url,
  first,
}: LinkRowProps): JSX.Element {
  const t = useAdwaita();
  const [failure, setFailure] = useState<string | undefined>(undefined);

  const open = () =>
    openExternal(url).catch((error: unknown) =>
      setFailure(error instanceof Error ? error.message : String(error)),
    );

  return (
    <div style={toolCell(t, first)}>
      <div style={linkRowStyle(t)} onClick={open}>
        <T
          size="caption"
          color={mutedText(t)}
          align="right"
          style={rankColumn(t)}
        >
          {String(rank).padStart(2, "0")}
        </T>
        <div style={toolBodyColumn}>
          <T
            size={ROW_LEAD}
            weight={emphasisWeight(t)}
            style={lineText(t.color.text.primary)}
          >
            {title}
          </T>
          <T
            size="caption"
            style={lineText(
              meta === "" ? mutedText(t) : t.color.text.secondary,
            )}
          >
            {meta}
          </T>
        </div>
      </div>
      {failure === undefined ? null : (
        <div style={toolLine(t)}>
          <T
            size="caption"
            color={t.color.functional.destructive}
            style={toolGrow}
          >
            {failure}
          </T>
        </div>
      )}
    </div>
  );
}

function skeletonBodyColumn(t: AdwaitaTheme): StyleDesc {
  return { ...toolBodyColumn, gap: t.space.xs };
}

export function LinkListSkeleton(): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={{ ...toolColumn(t), paddingTop: t.space.xs }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={toolCell(t, i === 0)}>
          <div style={{ ...rowShell(t), pointerEvents: "none" }}>
            <Skeleton width={t.space.lg} height={t.type.caption} />
            <div style={skeletonBodyColumn(t)}>
              <Skeleton
                width={
                  i === 1
                    ? t.control.rowSliderWidth
                    : t.control.filterEntryWidth
                }
                height={t.type.list}
              />
              <Skeleton
                width={t.control.comboPillMaxWidth}
                height={t.type.caption}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
