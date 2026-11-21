import { type JSX } from "react";
import { SessionStatus } from "./SessionStatus";
import { useSessionStats } from "../hooks/useSessionStats";
import type { TranscriptItem } from "../lib/agent/transcriptState";

export interface SessionStatusSlotProps {
  projectPath: string;

  bookmark: string | null;

  items: readonly TranscriptItem[];

  running: boolean;

  sessionStart?: number;

  now?: number;

  progress?: string | null;
}

export function SessionStatusSlot(props: SessionStatusSlotProps): JSX.Element {
  const stats = useSessionStats(
    props.items,
    props.running,
    props.sessionStart,
    props.now,
  );
  return (
    <SessionStatus
      projectPath={props.projectPath}
      bookmark={props.bookmark}
      stats={stats}
      progress={props.progress}
    />
  );
}
