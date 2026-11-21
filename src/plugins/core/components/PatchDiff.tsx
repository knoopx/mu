import { memo, type JSX } from "react";
import {
  DiffText,
  useAdwaita,
  type AdwaitaTheme,
  type DiffRow,
} from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { useDiffTokens } from "../hooks/useDiffTokens";
import { patchHeaderFill } from "../lib/ui/theme";
import { PATCH_CONTEXT } from "../lib/agent/patchView";

export const PatchDiff = memo(function PatchDiff({
  patch,
  rows,
  fileHeader = false,
}: {
  patch: string;
  rows: readonly DiffRow[];
  fileHeader?: boolean;
}): JSX.Element {
  const t = useAdwaita();
  const tokenize = useDiffTokens(rows);
  return (
    <div style={{ ...patchBlock(t) }}>
      <DiffText
        patch={patch}
        rows={rows}
        tokenize={tokenize}
        headerFill={patchHeaderFill(t)}
        fileHeader={fileHeader}
        context={PATCH_CONTEXT}
        maxRows={0}
      />
    </div>
  );
});

const patchBlock = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  flexShrink: 0,
});
