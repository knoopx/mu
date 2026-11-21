import { memo, useMemo, type JSX } from "react";
import { Tool, ToolContent, ToolHeader, type ToolState } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { StateSpinner } from "./StateSpinner";
import {
  outputModeFor,
  plainOutputOf,
  type OutputMode,
} from "../lib/ui/toolOutputMode";
import { PrintedOutput } from "./ToolPrintedOutput";
import { commandTextOf, pathTextOf } from "../lib/agent/toolInput";
import { PAGE_INSET } from "../lib/ui/transcriptLayout";
import { ToolBand } from "./ToolBand";
import { host } from "../../registry";
import { NO_PREVIEW } from "../lib/plugin/manifest";
import {
  answerBodiesOf,
  blockBodiesOf,
  headerChipsOf,
  ownsItsRows,
  toolIconFor,
  toolPreviewOf,
} from "../lib/plugin/surfaces";
import { headerSnippet } from "../lib/agent/toolPreview";
import { ToolHeaderChips } from "./ToolDataRows";
import type { ToolRowCell } from "../lib/ui/toolRowPaint";

import type { ToolTranscriptItem } from "../lib/agent/transcriptState";

export interface ToolExecutionProps {
  item: ToolTranscriptItem;
  style?: Partial<StyleDesc>;
}

function formatArgs(args: Record<string, unknown>): string {
  return Object.entries(args)
    .map(([key, value]) => `${key}=${JSON.stringify(value) ?? String(value)}`)
    .join(" ");
}

function previewFor(item: ToolTranscriptItem): string {
  const args = item.args ?? {};

  const command = commandTextOf(args);
  if (command !== "") return headerSnippet(command);

  const path = pathTextOf(args);
  if (path !== "") return headerSnippet(path);

  return headerSnippet(formatArgs(args));
}

function toToolState(item: ToolTranscriptItem): ToolState {
  switch (item.status) {
    case "running":
      return "running";
    case "error":
      return "output-error";
    default:
      return "output-available";
  }
}

interface ToolRowLook {
  state: ToolState;
  args: string;

  chips: readonly ToolRowCell[];
  outputMode: OutputMode;

  printed: string | null;
}

function argsLineOf(item: ToolTranscriptItem): string {
  const owned = toolPreviewOf(host(), item);

  if (owned === NO_PREVIEW) return "";
  return owned === null ? previewFor(item) : owned;
}

function toolRowLookOf(item: ToolTranscriptItem): ToolRowLook {
  const outputMode = outputModeFor(item);

  const printed =
    outputMode === "markdown" ? item.output : plainOutputOf(item.output);
  return {
    state: toToolState(item),
    args: argsLineOf(item),
    chips: headerChipsOf(host(), item),
    outputMode,

    printed: printed.trim() !== "" && !ownsItsRows(host(), item) ? printed : null,
  };
}

function answerPanelsOf(item: ToolTranscriptItem): JSX.Element[] {
  const blocks = blockBodiesOf(host(), item);
  const replaces = blocks.some((block) => block.replacesAnswer);
  const panels: JSX.Element[] = (
    replaces ? [] : answerBodiesOf(host(), item)
  ).map(({ key, frame, tone, body }) =>
    frame === "page" ? (
      <ToolContent key={key} open>
        {body}
      </ToolContent>
    ) : (
      <ToolContent key={key} open>
        <ToolBand tone={tone}>{body}</ToolBand>
      </ToolContent>
    ),
  );
  for (const { key, tone, body } of blocks)
    panels.push(
      <ToolContent key={key} open>
        <ToolBand tone={tone}>{body}</ToolBand>
      </ToolContent>,
    );
  return panels;
}

function ToolOutputBody(props: {
  item: ToolTranscriptItem;
  state: ToolState;
  outputMode: OutputMode;
  printed: string;
}): JSX.Element {
  const { item, state, outputMode, printed } = props;

  if (state === "output-error")
    return (
      <ToolContent open>
        <ToolBand tone="failure" style={{ flexShrink: 1 }}>
          <PrintedOutput text={printed} mode={outputMode} failure />
        </ToolBand>
      </ToolContent>
    );
  if (outputMode === "code")
    return (
      <ToolContent open>
        <ToolBand style={{ flexShrink: 1 }}>
          <PrintedOutput text={printed} mode={outputMode} />
        </ToolBand>
      </ToolContent>
    );
  return (
    <ToolContent open>
      <ToolBand style={{ flexShrink: 1 }}>
        <PrintedOutput text={item.output} mode={outputMode} />
      </ToolBand>
    </ToolContent>
  );
}

export const ToolExecution = memo(function ToolExecution(
  props: ToolExecutionProps,
): JSX.Element {
  const { item } = props;

  const look = useMemo(() => toolRowLookOf(item), [item]);
  const panels = useMemo(() => answerPanelsOf(item), [item]);

  return (
    <Tool
      open
      style={{
        width: "100%",
        minWidth: 0,
        flexShrink: 1,
        paddingLeft: PAGE_INSET,
        paddingRight: PAGE_INSET,
        ...props.style,
      }}
    >
      <ToolHeader
        state={look.state}
        title={item.name}
        args={look.args}
        icon={toolIconFor(host(), item.name)}
        spinnerSlot={<StateSpinner />}
        chipsSlot={
          look.chips.length === 0 ? undefined : (
            <ToolHeaderChips cells={look.chips} />
          )
        }
      />
      {panels}
      {look.printed === null ? null : (
        <ToolOutputBody
          item={item}
          state={look.state}
          outputMode={look.outputMode}
          printed={look.printed}
        />
      )}
    </Tool>
  );
});
