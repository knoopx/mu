import { Skeleton, useAdwaita } from "adwaita-gpuix";
import { memo, useMemo, type JSX } from "react";

import { MutedProse } from "../../core/components/MutedProse";
import {
  ToolFailedBody,
  ToolRunningBody,
} from "../../core/components/ToolStateBody";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import { toolColumn, toolLine } from "../../core/lib/ui/toolRows";
import { FETCH_COMMAND_NAME } from "../constants";
import { fetchDetailsOf } from "../lib/preview";

export function isFetchCommand(name: string): boolean {
  return name.toLowerCase() === FETCH_COMMAND_NAME;
}

function PageSkeleton(): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={{ ...toolColumn(t), pointerEvents: "none" }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={toolLine(t)}>
          <Skeleton
            width={
              i === 0 ? t.control.rowSliderWidth : t.control.filterEntryWidth
            }
            height={t.type.caption}
          />
        </div>
      ))}
    </div>
  );
}

export interface FetchedPageProps {
  item: ToolTranscriptItem;
}

export const FetchedPage = memo(function FetchedPage({
  item,
}: FetchedPageProps): JSX.Element | null {
  const details = fetchDetailsOf(item);

  const source = useMemo(
    () => (details === undefined ? "" : details.excerpt.join("\n")),
    [details],
  );

  if (item.status === "error") {
    const message = item.output.trim();
    return (
      <ToolFailedBody
        text={message === "" ? "The page could not be read" : message}
      />
    );
  }

  if (item.status === "running" && details === undefined) {
    return (
      <ToolRunningBody>
        <PageSkeleton />
      </ToolRunningBody>
    );
  }

  if (details === undefined) return null;

  if (details.status === "empty") return null;

  return <MutedProse source={source} />;
});
