import type { EventPayload } from "@gpuix/native";
export interface ListKeyHandlers {
  onUp?: () => void;

  onDown?: () => void;

  onPageUp?: () => void;

  onPageDown?: () => void;

  onEnter?: () => void;

  onSpace?: () => void;

  onEscape?: () => void;
}

const LIST_KEY_ACTIONS: Record<string, keyof ListKeyHandlers> = {
  up: "onUp",
  arrowup: "onUp",
  down: "onDown",
  arrowdown: "onDown",
  pgup: "onPageUp",
  pageup: "onPageUp",
  page_up: "onPageUp",
  pgdown: "onPageDown",
  pagedown: "onPageDown",
  page_down: "onPageDown",
  enter: "onEnter",
  " ": "onSpace",
  escape: "onEscape",
};

export type ListStep =
  | "up"
  | "down"
  | "page-up"
  | "page-down"
  | "first"
  | "last";

const LIST_STEPS: Record<string, ListStep> = {
  up: "up",
  arrowup: "up",
  down: "down",
  arrowdown: "down",
  pgup: "page-up",
  pageup: "page-up",
  page_up: "page-up",
  pgdown: "page-down",
  pagedown: "page-down",
  page_down: "page-down",
  home: "first",
  end: "last",
};

export const listStepOf = (key: string): ListStep | null =>
  LIST_STEPS[key.toLowerCase()] ?? null;

export function handleListKey(
  event: EventPayload,
  handlers: ListKeyHandlers,
): void {
  const action = LIST_KEY_ACTIONS[(event.key ?? "").toLowerCase()];
  if (!action) return;
  handlers[action]?.();
}
