import type { JSX } from "react";
import type { IconName } from "adwaita-gpuix";

import {
  ToolRunning,
  ToolStatusNote,
  ToolUnknownResult,
} from "../../core/components/ToolDataRows";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type { ToolRowTone } from "../../core/lib/ui/toolRowPaint";
import { GITHUB_COMMAND_NAMES } from "../constants";
import { fileBodyLines } from "../lib/format";
import { githubToolViewOf, type GithubToolView } from "../lib/toolView";

import { CommitRow } from "./CommitRow";
import { FileRow } from "./FileRow";
import { IssueRow } from "./IssueRow";
import { ProfileRow } from "./ProfileRow";
import { PullRow } from "./PullRow";
import { ReleaseRow } from "./ReleaseRow";
import { RepoRow } from "./RepoRow";
import { SearchRow } from "./SearchRow";
import { TreeRow } from "./TreeRow";

export function isGithubCommand(name: string): boolean {
  return GITHUB_COMMAND_NAMES.includes(name.toLowerCase());
}

const STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  empty: "warn",
  binary: "warn",
};

const STATUS_ICONS: Readonly<Record<string, IconName>> = {
  empty: "search-off",
  binary: "warning",
};

function card(view: GithubToolView): JSX.Element | null {
  switch (view.call.kind) {
    case "file":
      return <FileRow view={view} />;
    case "tree":
      return <TreeRow view={view} />;
    case "pr":
      return <PullRow view={view} />;
    case "commit":
      return <CommitRow view={view} />;
    case "issue":
      return <IssueRow view={view} />;
    case "release":
    case "releases":
      return <ReleaseRow view={view} />;
    case "search":
      return <SearchRow view={view} />;
    case "user":
      return <ProfileRow view={view} />;
    default:
      return <RepoRow view={view} />;
  }
}

function reasonBody(view: GithubToolView, note: string): JSX.Element | null {
  if (note === "") return null;
  return (
    <ToolStatusNote
      status={view.status}
      note={note}
      tones={STATUS_TONES}
      icons={STATUS_ICONS}
    />
  );
}

export function githubHasBody(item: ToolTranscriptItem): boolean {
  if (item.status === "running") return true;
  const view = githubToolViewOf(
    item.name,
    item.args,
    item.details,
    item.status,
  );
  if (view === null) return true;

  if (view.status === "empty") return false;
  if (view.status !== "ok")
    return (view.status === "binary" ? view.note : view.note) !== "";
  return view.call.kind === "file" ? fileBodyLines(view.body).length > 0 : true;
}

export function GithubToolRows({
  item,
}: {
  item: ToolTranscriptItem;
}): JSX.Element | null {
  const tool = item.name.toLowerCase();

  if (item.status === "running") return <ToolRunning />;

  const view = githubToolViewOf(
    item.name,
    item.args,
    item.details,
    item.status,
  );

  if (view === null) return <ToolUnknownResult item={item} tool={tool} />;

  if (view.status === "empty") return null;

  if (view.status !== "ok") return reasonBody(view, view.note);

  return card(view);
}
