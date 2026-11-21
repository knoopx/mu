import { useCallback, useEffect, useState } from "react";
import type { DiffRow, DiffToken } from "adwaita-gpuix";
import { diffTokensOf, type PatchTokens } from "../lib/syntax/diff";

export function useDiffTokens(
  rows: readonly DiffRow[],
): (row: DiffRow) => DiffToken[] | undefined {
  const [tokens, setTokens] = useState<PatchTokens>({});

  useEffect(() => {
    let live = true;
    setTokens({});
    void diffTokensOf(rows)
      .then((next) => {
        if (live) setTokens(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [rows]);

  return useCallback((row: DiffRow) => tokens[row.id], [tokens]);
}
