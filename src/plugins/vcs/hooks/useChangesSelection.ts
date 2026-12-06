import { useEffect, useMemo, useState } from "react";
import type { FilePanelFocus } from "../types";

export interface ChangesSelection {
  focus: FilePanelFocus;
  setFocus(focus: FilePanelFocus): void;
}

export function useChangesSelection(fileCount: number): ChangesSelection {
  const [focus, setFocus] = useState<FilePanelFocus>("stack");

  useEffect(() => {
    if (fileCount === 0) setFocus("stack");
  }, [fileCount]);

  // One object for one panel state, as usePanelStates holds its map by: a
  // fresh one here says this panel moved on every paint of the log.
  return useMemo(() => ({ focus, setFocus }), [focus, setFocus]);
}
