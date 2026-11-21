import { type ComponentType, type JSX } from "react";
import type { PromptTemplate } from "@earendil-works/pi-coding-agent";
import { Icon, T, useAdwaita } from "adwaita-gpuix";
import { ScrollView } from "./ScrollView";
import { useBanner } from "../hooks/useBanner";
import type { BannerBlockSurface, BannerContext } from "../lib/plugin/manifest";
import { mutedText } from "../lib/ui/theme";
import { STATE_GLYPH, lineBox } from "../lib/ui/tokens";

export interface BannerProps {
  cwd: string;

  banners?: unknown;

  promptTemplates(): readonly PromptTemplate[];

  sendInstruction(text: string): void;
}

const views = new WeakMap<
  BannerBlockSurface,
  ComponentType<{ ctx: BannerContext }>
>();

function viewFor(
  block: BannerBlockSurface,
): ComponentType<{ ctx: BannerContext }> {
  const standing = views.get(block);
  if (standing !== undefined) return standing;
  const View = (props: { ctx: BannerContext }): JSX.Element | null => {
    const state = block.use === undefined ? null : block.use(props.ctx);

    return block.content(state, props.ctx);
  };
  views.set(block, View);
  return View;
}

function BannerProblems(props: { problems: readonly string[] }): JSX.Element {
  const t = useAdwaita();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        flexShrink: 0,
        gap: t.space.xs,
        paddingTop: t.space.md,
      }}
    >
      {props.problems.map((problem) => (
        <div
          key={problem}
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: t.space.sm,
          }}
        >
          <Icon
            name="circle-alert"
            size={STATE_GLYPH}
            color={t.color.functional.warning}
            style={{ flexShrink: 0 }}
          />
          <T
            size="caption"
            color={mutedText(t)}
            style={{
              lineHeight: lineBox(t, "caption"),
              flexGrow: 1,
              minWidth: 0,
            }}
          >
            {problem}
          </T>
        </div>
      ))}
    </div>
  );
}

export function Banner(props: BannerProps): JSX.Element {
  const banner = useBanner({
    cwd: props.cwd,
    active: true,
    banners: props.banners,
    promptTemplates: props.promptTemplates,
    actions: {
      sendInstruction: props.sendInstruction,
    },
  });

  const blocks = banner.instances.flatMap((instance): JSX.Element[] => {
    const block = banner.blockFor(instance);
    if (block === null) return [];
    const View = viewFor(block);
    return [
      <View
        key={`${instance.type}:${instance.key}`}
        ctx={banner.contextFor(instance)}
      />,
    ];
  });
  const rows =
    banner.problems.length > 0
      ? [
          ...blocks,
          <BannerProblems key="problems" problems={banner.problems} />,
        ]
      : blocks;

  return (
    <ScrollView
      follow="top"
      estimatedItemHeight={220}
      style={{
        flexGrow: 1,
        flexShrink: 1,
        minHeight: 0,
        gap: 0,
        overflow: "hidden",
      }}
    >
      {rows}
    </ScrollView>
  );
}
