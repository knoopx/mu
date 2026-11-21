import type { JSX, ReactNode } from "react";
import { T, useAdwaita } from "adwaita-gpuix";
import type {} from "@gpuix/react";
import { column } from "../lib/ui/layout";
import { mutedText } from "../lib/ui/theme";
import { titleWeight } from "../lib/ui/tokens";

export type BannerPadding = "none" | "sm" | "md" | "lg";

export interface BannerBlockProps {
  children: ReactNode;

  top?: BannerPadding;
  bottom?: BannerPadding;
  gap?: number;
}

export function BannerBlock(props: BannerBlockProps): JSX.Element {
  const t = useAdwaita();
  const pad = (step: BannerPadding): number =>
    step === "none" ? 0 : t.space[step];
  return (
    <div
      style={column(props.gap ?? t.space.sm, {
        width: "100%",
        flexShrink: 0,
        paddingTop: pad(props.top ?? "none"),
        paddingBottom: pad(props.bottom ?? "none"),
      })}
    >
      {props.children}
    </div>
  );
}

export interface BannerSectionTitleProps {
  title: string;

  trailing?: string;
}

export function BannerSectionTitle(
  props: BannerSectionTitleProps,
): JSX.Element {
  const t = useAdwaita();
  return (
    <BannerBlock top="md" bottom="sm" gap={0}>
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "baseline",
          gap: t.space.sm,
        }}
      >
        <T size="title4" weight={titleWeight(t)} color={t.color.text.primary}>
          {props.title}
        </T>
        {props.trailing !== undefined ? (
          <T
            size="caption"
            color={mutedText(t)}
            style={{ whiteSpace: "nowrap" }}
          >
            {props.trailing}
          </T>
        ) : null}
      </div>
    </BannerBlock>
  );
}
