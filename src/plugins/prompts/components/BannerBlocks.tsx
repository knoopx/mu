import { type JSX, useState } from "react";
import { Type } from "typebox";
import {
  T,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useAdwaita,
} from "adwaita-gpuix";
import { BannerBlock } from "../../core/components/BannerSection";
import { chipWrap, pillChip } from "../../core/lib/ui/chips";
import {
  figureChipFill,
  figureChipHoverFill,
  mutedText,
} from "../../core/lib/ui/theme";
import type { BannerBlockSurface } from "../../core/lib/plugin/manifest";
import { pillsFromTemplates, type PromptPill } from "../lib/pills";

export interface BannerPromptSettings {
  limit: number;
}

interface BannerPromptState {
  pills: readonly PromptPill[];
  shown: readonly PromptPill[];
}

function usePromptState(
  pills: readonly PromptPill[],
  limit: number,
): BannerPromptState {
  return { pills, shown: pills.slice(0, limit) };
}

function PromptPillChip(props: {
  pill: PromptPill;
  pressed: boolean;
  onPick: () => void;
}): JSX.Element {
  // The chip names the prompt and carries no argument slot: a click sends the
  // file's words as they stand.
  const t = useAdwaita();
  const { pill } = props;
  return (
    <div
      style={{
        ...pillChip(t),
        cursor: "pointer",
        backgroundColor: props.pressed
          ? figureChipHoverFill(t)
          : figureChipFill(t),
      }}
      onClick={props.onPick}
    >
      <T
        size="caption"
        color={t.color.text.primary}
        style={{ fontFamily: t.type.fontFamilyMono, whiteSpace: "nowrap" }}
      >
        {pill.name}
      </T>
    </div>
  );
}

function PromptPill(props: {
  pill: PromptPill;
  onPick: () => void;
}): JSX.Element {
  const [over, setOver] = useState(false);
  const chip = (
    <PromptPillChip pill={props.pill} pressed={over} onPick={props.onPick} />
  );

  if (props.pill.description.length === 0) return chip;
  return (
    <Tooltip side="top" open={over} onOpenChange={setOver}>
      <TooltipTrigger>{chip}</TooltipTrigger>
      <TooltipContent>{props.pill.description}</TooltipContent>
    </Tooltip>
  );
}

function BannerPrompts(props: {
  state: BannerPromptState;
  onPick: (body: string) => void;
}): JSX.Element {
  const t = useAdwaita();
  const state = props.state;
  const rest = state.pills.length - state.shown.length;
  return (
    <BannerBlock top="md" bottom="sm" gap={t.space.xs}>
      <div style={chipWrap(t)}>
        {state.shown.map((pill) => (
          <PromptPill
            key={`pill-${pill.name}`}
            pill={pill}
            onPick={() => props.onPick(pill.body)}
          />
        ))}
      </div>
      {rest > 0 ? (
        <T size="caption" color={mutedText(t)}>
          {"the command list runs the prompts the banner has no room for"}
        </T>
      ) : null}
    </BannerBlock>
  );
}

export const bannerPromptsBlock: BannerBlockSurface<
  BannerPromptSettings,
  BannerPromptState
> = {
  id: "prompts",
  settings: Type.Object({
    limit: Type.Optional(Type.Integer({ minimum: 1, default: 8 })),
  }),
  use: ({ settings, promptTemplates }) =>
    usePromptState(pillsFromTemplates(promptTemplates()), settings.limit),

  content: (state, ctx) =>
    state.pills.length === 0 ? null : (
      <BannerPrompts state={state} onPick={ctx.actions.sendInstruction} />
    ),
};
