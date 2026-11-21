import { useMemo, type JSX } from "react";
import { useAdwaita } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import { Composer, type ComposerProps } from "./composer/Composer";
import { StateSpinner } from "./StateSpinner";
import {
  ComposerAttachments,
  type ComposerAttachment,
} from "./composer/attachments";
import { AskComposer } from "../../interaction/components/AskComposer";
import type { AskRequest, AskResponse } from "../../interaction/types";
import { MARK_HANG, STATE_GLYPH } from "../lib/ui/tokens";

export interface ChatComposerSlotProps {
  gap: number;

  ask: {
    request: AskRequest | null;

    onAnswer: (response: AskResponse) => void;

    onCancel: () => void;
  };

  attachments: ComposerAttachment[];

  pasting: boolean;

  onRemoveAttachment: (id: string) => void;

  composer: ComposerProps;
}

const busyRow: StyleDesc = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  alignSelf: "stretch",
  gap: 0,
  flexShrink: 0,
  minWidth: 0,
};

const busyMark: StyleDesc = {
  flexShrink: 0,
  width: STATE_GLYPH,
  marginLeft: -MARK_HANG,
};

const busyBox: StyleDesc = {
  marginLeft: MARK_HANG - STATE_GLYPH,
  flexGrow: 1,
  flexBasis: 0,
  minWidth: 0,
};

function ComposerWithBusyMark(props: { composer: ComposerProps }): JSX.Element {
  const { composer } = props;

  // The mark's box is one constant, so the merged style is built once for the
  // style it stands on. Rebuilt every paint, it would be a new object each time,
  // and the band would throw its whole style sheet away on every streamed token.
  const style = useMemo(
    () => ({ ...composer.style, ...busyBox }),
    [composer.style],
  );

  if (composer.isStreaming === false) return <Composer {...composer} />;
  return (
    <div style={busyRow}>
      <StateSpinner style={busyMark} />
      <Composer {...composer} style={style} />
    </div>
  );
}

export function ChatComposerSlot(props: ChatComposerSlotProps): JSX.Element {
  const t = useAdwaita();
  const { ask } = props;
  if (ask.request !== null)
    return (
      <AskComposer
        request={ask.request}
        onAnswer={ask.onAnswer}
        onCancel={ask.onCancel}
        style={{ marginTop: props.gap }}
      />
    );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: t.space.sm,
        marginTop: props.gap,
        flexShrink: 0,
        minWidth: 0,
      }}
    >
      <ComposerAttachments
        attachments={props.attachments}
        busy={props.pasting}
        onRemove={props.onRemoveAttachment}
      />
      <ComposerWithBusyMark composer={props.composer} />
    </div>
  );
}
