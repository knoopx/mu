// The plates one tool answer stands on.
//
// A tool band is a stack: the words the call was asked in, what came back, the
// notes under each, and a quiet line at the foot. The codemode band and the nu
// band each drew that stack in their own file, so one change to the spacing had
// to be made twice and the card shape named twice. The stack is drawn here once,
// and each feature only says what its plates hold.

import { useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import { type JSX, type ReactNode } from "react";
import type { StyleDesc } from "@gpuix/react";

import { ToolBand } from "./ToolBand";
import { ToolCaptionLine } from "./ToolCaptionLine";
import { mutedText } from "../lib/ui/theme";
import { toolPlateStack } from "../lib/ui/toolRowPaint";
import type { ToolBandTone } from "../lib/ui/transcriptLayout";

/** One plate of the stack: its body, and the quiet lines that follow it. */
export interface ToolCard {
  key: string;

  tone?: ToolBandTone;

  /** A plate drawn in a column of its own, with no band around it. */
  column?: boolean;

  body: JSX.Element;

  notes: (JSX.Element | null)[];
}

/** One quiet line under a plate: a cost, a file, a note on the run. */
export function QuietLine({ text }: { text: string }): JSX.Element | null {
  const t = useAdwaita();
  if (text === "") return null;
  return <ToolCaptionLine color={mutedText(t)} text={text} />;
}

/** The plates stand one under the next, the way a band spaces its script, its
 * call lines and its output. */
const cardPlate = (t: AdwaitaTheme, first: boolean): Partial<StyleDesc> => ({
  flexShrink: 0,
  marginTop: first ? 0 : t.space.sm,
});

/**
 * The cards of one tool answer, drawn as plates: every card in its band, every
 * note under the card it belongs to, and whatever the caller keeps at the foot
 * of the stack.
 */
export function ToolCardStack({
  cards,
  tail,
}: {
  cards: ToolCard[];
  tail?: ReactNode;
}): JSX.Element {
  const t = useAdwaita();
  const blocks: JSX.Element[] = [];

  cards.forEach((card, at) => {
    blocks.push(
      card.column === true ? (
        <div key={card.key} style={cardPlate(t, at === 0)}>
          {card.body}
        </div>
      ) : (
        <ToolBand
          key={card.key}
          tone={card.tone}
          style={cardPlate(t, at === 0)}
        >
          {card.body}
        </ToolBand>
      ),
    );
    for (const note of card.notes) if (note !== null) blocks.push(note);
  });

  return (
    <div style={toolPlateStack(t)}>
      {blocks}
      {tail}
    </div>
  );
}
