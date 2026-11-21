import { T, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";
import { mutedText } from "../../core/lib/ui/theme";
import type { GateEntry } from "../lib/gate";

export interface ProgramPaneProps {
  entry: GateEntry | null;
  emptyText: string;
}

/** One decision, read whole: what it covers, what it does, and why it stands. */
export function ProgramPane({
  entry,
  emptyText,
}: ProgramPaneProps): JSX.Element {
  const t = useAdwaita();
  if (entry === null)
    return (
      <T size="caption" color={mutedText(t)}>
        {emptyText}
      </T>
    );
  return (
    <>
      <T size="body">{`${entry.key} - ${entry.action} for ${entry.scope}`}</T>
      <T size="caption" color={mutedText(t)}>
        {entry.pattern === ""
          ? "every word the program is started with"
          : `the words it covers: ${entry.pattern}`}
      </T>
      <T size="caption">{entry.label}</T>
      <T size="caption" color={mutedText(t)}>
        {`${entry.source ?? "a decision"} - ${entry.writeReason}`}
      </T>
    </>
  );
}
