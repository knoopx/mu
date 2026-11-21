import { SHORT_CHANGE_ID } from "../constants";
import type { RevsetDef } from "../types";
import type { ChangesPanelState } from "../hooks/useChangesPanel";

export interface StackChange {
  id: string;

  shortId: string;

  bookmarks: readonly string[];
}

export interface ChangeStackPaneServices {
  revset: RevsetDef;

  change: StackChange | null;

  pointAt(revset: RevsetDef): void;

  bookmark(name: string): Promise<void>;

  forget(name: string): Promise<void>;
}

export function changeStackPaneServicesOf(
  stack: ChangesPanelState,
): ChangeStackPaneServices {
  const change = stack.rows[stack.sel];
  return {
    revset: { label: stack.revsetLabel, revset: stack.currentRevset },
    change:
      change === undefined
        ? null
        : {
            id: change.change_id,
            shortId: change.change_id.slice(0, SHORT_CHANGE_ID),
            bookmarks: stack.bookmarks.get(change.change_id) ?? [],
          },
    pointAt: (revset: RevsetDef): void => stack.applyRevset(revset),
    bookmark: (name: string): Promise<void> => stack.applyBookmark(name),
    forget: (name: string): Promise<void> => stack.forgetBookmark(name),
  };
}
