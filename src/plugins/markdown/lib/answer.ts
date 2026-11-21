import { blocks, clipText } from "../../core/lib/agent/toolText";
import type { DocumentFigure } from "../types";

const EMPTY_NOTE =
  "The buffer holds no markup, so the pane draws no page. Write the document.";

const refusalSentenceOf = (change: DocumentFigure["changes"][number]): string =>
  `the change \`${clipText(change.find.replace(/\s+/g, " ").trim(), 60)}\` did not apply: ${change.reason}`;

export function documentAnswerOf(figure: DocumentFigure): string {
  if (figure.status === "refused")
    return `The move was refused: ${figure.error}`;

  if (figure.status === "empty") return blocks(EMPTY_NOTE);

  const refused = figure.changes.filter((change) => !change.applied);
  const landed =
    figure.changes.length === 0
      ? "The buffer now holds the markup you wrote."
      : refused.length === 0
        ? "Every change applied where its text stood."
        : figure.changes.length - refused.length === 0
          ? "No change applied."
          : "Some changes applied; the ones named here did not.";

  return blocks(landed, refused.map(refusalSentenceOf).join("\n"), PANE_NOTE);
}

const PANE_NOTE =
  "a change applies only where its text stands exactly once — make it unique and send it again";
