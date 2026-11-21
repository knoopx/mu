import type { JSX } from "react";
import type { PublicInstance } from "@gpuix/react";
import type { FileChange } from "adwaita-gpuix";
import { usePanelChrome } from "../../core/lib/composer/chrome";
import { ChangesPreview } from "./ChangesPreview";
import { FilePane } from "./FilePane";
import { PaneEmpty } from "./PaneEmpty";
import { PANEL_LIST_CAP } from "../constants";
import type { ChangeImage } from "../hooks/useChangeFiles";
import type { FilePanelFocus } from "../types";

export interface PanelFileState {
  files: readonly FileChange[];
  fileSel: number;

  focus: FilePanelFocus;

  fileListRef: { current: PublicInstance | null };

  diffRef: { current: PublicInstance | null };

  patch: string;

  selectFile(index: number): void;
}

export interface FilePreviewPaneProps {
  state: PanelFileState;

  image: ChangeImage | null;

  emptyText: string;
}

export function FilePreviewPane({
  state,
  image,
  emptyText,
}: FilePreviewPaneProps): JSX.Element {
  const s = usePanelChrome();
  const capped = state.files.slice(0, PANEL_LIST_CAP);
  const file = state.files[state.fileSel];

  return (
    <div style={s.widePane}>
      {capped.length === 0 ? (
        <PaneEmpty text={emptyText} style={s.emptyPane} />
      ) : (
        <>
          <FilePane
            files={capped}
            fileSel={state.fileSel}
            focused={state.focus === "files"}
            listRef={state.fileListRef}
            onSelect={state.selectFile}
          />
          <div style={s.paneRuleH} />
          <div style={s.previewPane}>
            <ChangesPreview
              path={file?.path ?? ""}
              status={file?.status ?? ""}
              patch={state.patch}
              image={image}
              diffRef={state.diffRef}
            />
          </div>
        </>
      )}
    </div>
  );
}
