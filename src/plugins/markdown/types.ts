import type { EditOutcome } from "../core/lib/utils/edits";

export type DocumentStatus = "shown" | "empty" | "refused";

// What a document artifact is: the markup itself, and the file it belongs to when
// it belongs to one. The log carries this whole state on the answer that left it,
// so a session read off disk shows the same page.
export interface DocumentFigure {
  status: DocumentStatus;

  path: string;

  text: string;

  lines: number;
  words: number;
  chars: number;

  applied: number;
  refused: number;
  changes: EditOutcome[];

  error: string;
}
