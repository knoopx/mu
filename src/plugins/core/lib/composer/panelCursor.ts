import type { ListStep } from "../ui/listNav";

export type BandKeys = "list" | "pane";

export interface BandCursor {
  rows: number;

  held: boolean;

  focus(target: BandKeys): void;

  step(step: ListStep): void;
}
