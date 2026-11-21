import type { ComposerPanelStatusSpec } from "../../core/components/composer/Composer";
import { SHORT_OP_ID } from "../constants";
import type { FilePanelFocus } from "../types";
import type { OplogPanelState } from "../hooks/useOplogPanel";
import {
  FILES_HINTS,
  OPLOG_FILE_HINTS,
  OPLOG_HINTS,
  STACK_HINTS,
} from "./shortcuts";
import { operationAge } from "./rowText";

export interface ChangesStatusView {
  rows: readonly { change_id: string; author: string }[];
  sel: number;
  files: readonly unknown[];

  revsetLabel: string;
  focus: FilePanelFocus;
}

export function changesStatus(
  changes: ChangesStatusView,
): ComposerPanelStatusSpec {
  const change = changes.rows[changes.sel];
  const files = `${changes.files.length} files`;
  const at =
    change === undefined
      ? ""
      : ` · ${change.change_id.slice(0, 8)} · ${change.author}`;

  return {
    message:
      `${String(changes.rows.length)} ${
        changes.rows.length === 1 ? "change" : "changes"
      } in ${changes.revsetLabel}${at}` + ` · ${files}`,
    hints: changes.focus === "stack" ? STACK_HINTS : FILES_HINTS,
  };
}

export function oplogStatus(oplog: OplogPanelState): ComposerPanelStatusSpec {
  const operation = oplog.rows[oplog.sel];
  const files = `${oplog.files.length} files`;
  const at =
    operation === undefined
      ? ""
      : ` · ${operation.op.slice(0, SHORT_OP_ID)} · ${operationAge(operation.time)}`;
  return {
    message: `${oplog.rows.length} operations${at} · ${files}`,
    hints: oplog.focus === "stack" ? OPLOG_HINTS : OPLOG_FILE_HINTS,
  };
}
