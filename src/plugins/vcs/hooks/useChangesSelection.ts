import { useEffect, useState } from "react";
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

  return { focus, setFocus };
}
