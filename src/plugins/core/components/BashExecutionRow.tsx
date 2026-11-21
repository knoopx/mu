import { memo, useMemo, type JSX } from "react";
import {
  Tool,
  ToolContent,
  ToolHeader,
  useAdwaita,
  type ToolState,
} from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import type { BashTranscriptItem } from "../lib/agent/transcriptState";
import { headerSnippet } from "../lib/agent/toolPreview";
import { PAGE_INSET } from "../lib/ui/transcriptLayout";
import { plainOutputOf } from "../lib/ui/toolOutputMode";
import type { ToolRowCell } from "../lib/ui/toolRowPaint";
import { PrintedOutput } from "./ToolPrintedOutput";
import { StateSpinner } from "./StateSpinner";
import { ToolBand } from "./ToolBand";
import { ToolHeaderChips, ToolStateNote } from "./ToolDataRows";

export interface BashExecutionRowProps {
  item: BashTranscriptItem;
  style?: Partial<StyleDesc>;
}

const stateOf = (item: BashTranscriptItem): ToolState => {
  if (item.status === "running") return "running";
  if (item.status === "error") return "output-error";
  if (item.status === "stopped") return "output-denied";
  return "output-available";
};

function exitChipsOf(item: BashTranscriptItem): ToolRowCell[] {
  return item.exitCode === undefined
    ? []
    : [{ label: "exit", value: String(item.exitCode) }];
}

const STOP_NOTE = "stopped before it ended";

// The right end of the header: what the line came back with. A line still
// running carries no press of its own — `esc` stops what the window is running,
// wherever the keyboard happens to stand.
function BashHeaderEnd({
  chips,
}: {
  chips: readonly ToolRowCell[];
}): JSX.Element | null {
  const t = useAdwaita();

  if (chips.length === 0) return null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        gap: t.space.xs,
        flexShrink: 0,
      }}
    >
      <ToolHeaderChips cells={chips} />
    </div>
  );
}

export const BashExecutionRow = memo(function BashExecutionRow({
  item,
  style,
}: BashExecutionRowProps): JSX.Element {
  const t = useAdwaita();

  const { running, stopped, failed, output, chips } = useMemo(
    () => ({
      running: item.status === "running",
      stopped: item.status === "stopped",
      failed: item.status === "error",

      output: plainOutputOf(item.output),
      chips: exitChipsOf(item),
    }),
    [item],
  );

  return (
    <Tool
      open
      style={{
        width: "100%",
        minWidth: 0,
        flexShrink: 1,
        paddingLeft: PAGE_INSET,
        paddingRight: PAGE_INSET,
        ...style,
      }}
    >
      <ToolHeader
        state={stateOf(item)}
        title="command"
        args={headerSnippet(item.command)}
        {...(running ? { spinnerSlot: <StateSpinner /> } : {})}
        chipsSlot={<BashHeaderEnd chips={chips} />}
      />
      {output === "" && !stopped ? null : (
        <ToolContent open>
          {output === "" ? null : (
            <ToolBand
              tone={failed ? "failure" : "answer"}
              style={{ flexShrink: 1 }}
            >
              <PrintedOutput
                text={output}
                mode="code"
                {...(failed ? { failure: true } : {})}
              />
            </ToolBand>
          )}
          {stopped ? (
            <ToolStateNote icon="stop" tone="warn" text={STOP_NOTE} />
          ) : null}
        </ToolContent>
      )}
    </Tool>
  );
});
