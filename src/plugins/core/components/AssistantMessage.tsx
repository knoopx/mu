import { memo, useMemo } from "react";
import { Message, MessageContent, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";
import type { StyleDesc } from "@gpuix/react";

import { Markdown } from "./Markdown";
import { MutedProse } from "./MutedProse";
import { PAGE_INSET } from "../lib/ui/transcriptLayout";
import { proseMeasure } from "../lib/ui/tokens";
import { TurnStatsLine } from "./TurnStats";

import type { TranscriptItem } from "../lib/agent/transcriptState";
import type { TurnStats } from "../lib/agent/turnStats";

type AssistantTranscriptItem = Extract<TranscriptItem, { kind: "assistant" }>;

export interface AssistantMessageProps {
  item: AssistantTranscriptItem;

  stats?: TurnStats;
  style?: Partial<StyleDesc>;
}

function bodyOf(
  item: AssistantTranscriptItem,
  proseStyle: StyleDesc,
): JSX.Element | null {
  if (!item.text) return null;
  return <Markdown source={item.text} style={proseStyle} />;
}

export const AssistantMessage = memo(function AssistantMessage(
  props: AssistantMessageProps,
): JSX.Element {
  const t = useAdwaita();
  const { item } = props;
  const stats = props.stats;
  const showStats = stats !== undefined && stats.settled;

  const proseStyle: StyleDesc = useMemo(
    () => ({ padding: 0, maxWidth: proseMeasure(t) }),
    [t],
  );

  return (
    <Message
      style={{
        paddingLeft: PAGE_INSET,
        paddingRight: PAGE_INSET,
        ...props.style,
      }}
    >
      <MessageContent style={{ gap: t.space.md }}>
        {item.reasoning ? <MutedProse source={item.reasoning} /> : null}
        {bodyOf(item, proseStyle)}
        {showStats && stats !== undefined ? (
          <TurnStatsLine stats={stats} />
        ) : null}
      </MessageContent>
    </Message>
  );
});
