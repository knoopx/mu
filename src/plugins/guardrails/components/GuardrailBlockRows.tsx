import { Icon, T, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import { STATE_GLYPH } from "../../core/lib/ui/tokens";
import {
  toolGapColumn,
  toolLineFlush,
  toolMark,
  toolText,
} from "../../core/lib/ui/toolRows";
import { BLOCK_MARK } from "../lib/externalCommands";

/** A call refused at the gate: the mark rides in the tool's own words. */
export function externalBlockOf(item: ToolTranscriptItem): string {
  if (item.status !== "error") return "";
  const at = item.output.indexOf(BLOCK_MARK);
  if (at < 0) return "";
  const line = (item.output.slice(at).split("\n")[0] ?? "").trim();
  return line.slice(BLOCK_MARK.length).replace(/^:\s*/, "").trim();
}

export function GuardrailBlockRows({ reason }: { reason: string }): JSX.Element {
  const t = useAdwaita();
  const ink = t.color.functional.destructive;
  return (
    <div style={toolGapColumn(t)}>
      <div style={toolLineFlush(t)}>
        <Icon
          name="block"
          size={STATE_GLYPH}
          color={ink}
          style={toolMark}
        />
        <T size="caption" color={ink} style={toolText(t)}>
          {"a program outside mu did not start"}
        </T>
      </div>
      <div style={toolLineFlush(t)}>
        <T size="caption" color={t.color.text.primary} style={toolText(t)}>
          {reason}
        </T>
      </div>
    </div>
  );
}
