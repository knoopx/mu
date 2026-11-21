import type { JSX, ReactNode } from "react";
import { useAdwaita, type IconName } from "adwaita-gpuix";

import {
  ToolRowList,
  ToolRunning,
  ToolStatusNote,
  ToolUnknownResult,
} from "../../core/components/ToolDataRows";
import { ToolCaptionLine } from "../../core/components/ToolCaptionLine";
import { PatchDiff } from "../../core/components/PatchDiff";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import {
  headerLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";

import { buildNativeTheme } from "../../core/lib/ui/theme";
import {
  toolCellOf,
  type ToolRowCell,
  type ToolRowTone,
} from "../../core/lib/ui/toolRowPaint";
import { toolGapColumn } from "../../core/lib/ui/toolRows";
import { emphasisWeight } from "../../core/lib/ui/tokens";
import { previewLineHeight } from "../../core/lib/ui/transcriptLayout";
import {
  MAX_OUTPUT_LINES,
  plainOutputOf,
} from "../../core/lib/ui/toolOutputMode";
import {
  VCS_BADGE_VARIANTS,
  VCS_NEW_TOOL,
  VCS_CONFLICTS_TOOL,
  VCS_DESCRIBE_TOOL,
  VCS_FILE_DIFF_TOOL,
  VCS_FILE_HISTORY_SHOW_TOOL,
  VCS_FILE_HISTORY_TOOL,
  VCS_FILE_SPLIT_TOOL,
  VCS_HUNK_LIST_TOOL,
  VCS_HUNK_SPLIT_TOOL,
  VCS_LOG_TOOL,
  VCS_OPLOG_TOOL,
  VCS_SQUASH_TOOL,
  VCS_COMMAND_NAMES,
} from "../constants";
import { laneRowsOf } from "../lib/graphRows";
import { vcsToolViewOf } from "../lib/toolView";
import type { VcsToolView } from "../types";
import { VcsGraphRows } from "./VcsGraphRows";
import { VcsSplitRows } from "./VcsSplitRows";

const RUNNING_TEXT: Record<string, string> = {
  [VCS_LOG_TOOL]: "reading the log",
  [VCS_FILE_DIFF_TOOL]: "reading the patch",
  [VCS_FILE_HISTORY_TOOL]: "reading file history",
  [VCS_FILE_HISTORY_SHOW_TOOL]: "reading the file at a revision",
  [VCS_CONFLICTS_TOOL]: "checking for conflicts",
  [VCS_OPLOG_TOOL]: "reading the operation log",
  [VCS_DESCRIBE_TOOL]: "writing the description",
  [VCS_NEW_TOOL]: "opening a change",
  [VCS_SQUASH_TOOL]: "folding one change into another",
  [VCS_FILE_SPLIT_TOOL]: "splitting the change by file",
  [VCS_HUNK_LIST_TOOL]: "listing the hunks",
  [VCS_HUNK_SPLIT_TOOL]: "splitting the change by hunk",
};

const EMPTY_TEXT: Record<string, string> = {
  [VCS_LOG_TOOL]: "no commits",
  [VCS_FILE_DIFF_TOOL]: "no changes",
  [VCS_FILE_HISTORY_TOOL]: "no revisions",
  [VCS_FILE_HISTORY_SHOW_TOOL]: "empty file",
  [VCS_CONFLICTS_TOOL]: "no conflicts",
  [VCS_OPLOG_TOOL]: "no operations",
  [VCS_HUNK_LIST_TOOL]: "no hunks",
  [VCS_DESCRIBE_TOOL]: "nothing written",
  [VCS_NEW_TOOL]: "nothing opened",
  [VCS_SQUASH_TOOL]: "nothing folded",
  [VCS_FILE_SPLIT_TOOL]: "nothing selected",
  [VCS_HUNK_SPLIT_TOOL]: "nothing selected",
};

const VCS_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  "empty-selected": "warn",
  binary: "warn",
};

const VCS_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  "empty-selected": "warning",
  binary: "warning",
};

const PATH_TOOLS: readonly string[] = [
  VCS_FILE_DIFF_TOOL,
  VCS_FILE_HISTORY_TOOL,
  VCS_FILE_HISTORY_SHOW_TOOL,
];

const HISTORY_TOOLS: readonly string[] = [
  VCS_LOG_TOOL,
  VCS_OPLOG_TOOL,
  VCS_FILE_HISTORY_TOOL,
];

const VCS_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "reading the repo",

  clean: [],
  empty: {},
  emptyDefault: "nothing found",
  stated: {},
};

export function isVcsCommand(name: string): boolean {
  return VCS_COMMAND_NAMES.includes(name.toLowerCase());
}

export const vcsToolPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(
    item,
    vcsToolViewOf(item.name, item.args, item.details, item.status),
    VCS_WORDS,
    headerOf,
  );

function statusWord(tool: string, view: VcsToolView): string {
  if (view.status === "ok") return "";
  if (view.status === "unsupported") return "no repo here";
  if (view.status === "binary") return "binary file";
  return EMPTY_TEXT[tool] ?? "nothing found";
}

function headerOf(tool: string, view: VcsToolView): string {
  return headerLineOf(scopeOf(tool, view), [
    view.status === "ok" ? view.headline : "",
    statusWord(tool, view),
  ]);
}

export function vcsChipsOf(item: ToolTranscriptItem): readonly ToolRowCell[] {
  const view = vcsToolViewOf(item.name, item.args, item.details, item.status);
  if (view === null) return [];
  const said = vcsToolPreviewOf(item);
  return view.cells.filter((cell) => !said.includes(cell.value));
}

function scopeOf(tool: string, view: VcsToolView): string {
  if (tool === VCS_OPLOG_TOOL) return "op log";
  if (PATH_TOOLS.includes(tool)) return toolCellOf(view.cells, "path");
  if (tool === VCS_DESCRIBE_TOOL)
    return join([
      toolCellOf(view.cells, "rev"),
      toolCellOf(view.cells, "change"),
    ]);
  if (tool === VCS_NEW_TOOL)
    return join([
      toolCellOf(view.cells, "parent"),
      toolCellOf(view.cells, "insert after"),
    ]);
  if (tool === VCS_FILE_SPLIT_TOOL)
    return join([
      toolCellOf(view.cells, "rev"),
      toolCellOf(view.cells, "files"),
    ]);
  if (tool === VCS_SQUASH_TOOL)
    return join([
      toolCellOf(view.cells, "from"),
      toolCellOf(view.cells, "into"),
    ]);
  return toolCellOf(view.cells, "rev");
}

function join(parts: readonly string[]): string {
  return parts.filter((part) => part !== "").join(" · ");
}

function VcsViewBody({
  view,
  before,
  after,
}: {
  view: VcsToolView;
  before?: ReactNode;
  after?: ReactNode;
}): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={toolGapColumn(t)}>
      {before ?? null}
      <ToolRowList rows={view.rows} variants={VCS_BADGE_VARIANTS} />
      <ToolStatusNote
        status={view.status}
        note={view.note}
        tones={VCS_STATUS_TONES}
        icons={VCS_STATUS_ICONS}
      />
      {after ?? null}
    </div>
  );
}

function VcsMessageBody({ text }: { text: string }): JSX.Element | null {
  const t = useAdwaita();
  if (text.trim() === "") return null;
  const lines = text.replace(/\s+$/, "").split("\n");

  return (
    <>
      {lines.map((line, index) => (
        <ToolCaptionLine
          key={`message-${String(index)}`}
          text={line.trim()}
          color={t.color.text.primary}
          weight={index === 0 ? emphasisWeight(t) : undefined}
          flush
        />
      ))}
    </>
  );
}

function cardHasInk(view: VcsToolView): boolean {
  return (
    view.rows.length > 0 ||
    view.note !== "" ||
    view.patch !== null ||
    view.content !== ""
  );
}

function VcsFileBody({
  path,
  content,
}: {
  path: string;
  content: string;
}): JSX.Element | null {
  const t = useAdwaita();
  if (content.trim() === "") return null;
  const lineHeight = previewLineHeight(t);

  return (
    <code
      code={plainOutputOf(content)}
      path={path}
      theme={buildNativeTheme(t)}
      style={{
        maxHeight: MAX_OUTPUT_LINES * lineHeight,
        overflow: "hidden",
        flexShrink: 0,
        fontSize: t.type.caption,
        lineHeight,
        fontFamily: t.type.fontFamilyMono,
        color: t.color.text.primary,
      }}
    />
  );
}

export interface VcsToolRowsProps {
  item: ToolTranscriptItem;
}

export function VcsToolRows({ item }: VcsToolRowsProps): JSX.Element | null {
  const tool = item.name.toLowerCase();

  if (item.status === "running") return <ToolRunning />;

  const view = vcsToolViewOf(item.name, item.args, item.details, item.status);

  if (view === null) return <ToolUnknownResult item={item} tool={tool} />;

  if (tool === VCS_FILE_SPLIT_TOOL || tool === VCS_HUNK_SPLIT_TOOL)
    return <VcsSplitRows view={view} />;

  if (!cardHasInk(view)) return null;

  const lanes = HISTORY_TOOLS.includes(tool) ? laneRowsOf(view.rows) : null;
  if (lanes !== null) return <VcsGraphRows view={view} lanes={lanes} />;

  if (tool === VCS_FILE_DIFF_TOOL)
    return (
      <>
        <VcsViewBody view={view} />
        {view.patch === null ? null : (
          <PatchDiff
            patch={view.patch.patch}
            rows={view.patch.rows}
            fileHeader
          />
        )}
      </>
    );

  if (tool === VCS_FILE_HISTORY_SHOW_TOOL)
    return (
      <>
        <VcsViewBody view={view} />
        <VcsFileBody
          path={toolCellOf(view.cells, "path")}
          content={view.content}
        />
      </>
    );

  if (
    tool === VCS_DESCRIBE_TOOL ||
    tool === VCS_SQUASH_TOOL ||
    tool === VCS_NEW_TOOL
  )
    return (
      <VcsViewBody
        view={view}
        before={<VcsMessageBody text={view.content} />}
      />
    );

  return <VcsViewBody view={view} />;
}
