import { useEffect, useMemo, useState } from "react";

import {
  readRunsOf,
  sourceRunsOf,
  type SourceRowTokens,
  type SourceRun,
} from "../lib/syntax/sourceRows";
import type { ToolPaintRow } from "../lib/ui/toolRowPaint";

export function useSourceTokens(
  rows: readonly ToolPaintRow[],
): SourceRowTokens {
  const [tokens, setTokens] = useState<SourceRowTokens>({});

  // The signature is every line of every run, joined: it is the whole source
  // text read once more, so it stands with the rows it was cut from instead of
  // being rebuilt on each render that shows the same rows.
  const { runs, signature } = useMemo(() => {
    const found = sourceRunsOf(rows);
    return { runs: found, signature: signatureOf(found) };
  }, [rows]);

  useEffect(() => {
    if (signature === "") {
      setTokens((previous) =>
        Object.keys(previous).length === 0 ? previous : {},
      );
      return;
    }

    let live = true;
    void readRunsOf(runs)
      .then((next) => {
        if (live) setTokens(next);
      })
      .catch(() => undefined);

    return () => {
      live = false;
    };
  }, [signature]);

  return tokens;
}

function signatureOf(runs: readonly SourceRun[]): string {
  if (runs.length === 0) return "";
  return runs
    .map(
      (run) =>
        `${run.path}\u0000${String(run.at)}\u0000${String(run.lines.length)}\u0000${run.lines.join("\u0001")}`,
    )
    .join("\u0002");
}
