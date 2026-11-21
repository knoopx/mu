import type { IconName } from "adwaita-gpuix";
import type {
  ComposerPanelRow,
  ComposerRowFigure,
} from "../../components/composer/Composer";
import { matchesQuery } from "../composer/options";
import { cappedPanelStatusText } from "../composer/options";
import { SESSION_ROWS_CAP, type SessionListRow } from "./sessionList";

const SESSION_FIGURES: readonly {
  icon: IconName;
  pick: (row: SessionListRow) => string;
}[] = [
  { icon: "rotateLeft", pick: (row) => String(row.messages) },
  { icon: "schedule", pick: (row) => row.duration },
  { icon: "history", pick: (row) => row.age },
];

const figuresOf = (row: SessionListRow): ComposerRowFigure[] =>
  SESSION_FIGURES.map((figure) => ({
    icon: figure.icon,
    text: figure.pick(row),
  }));

export function sessionRows(
  sessions: readonly SessionListRow[],
  query: string,
): ComposerPanelRow[] {
  return sessions
    .filter((s) => matchesQuery(query, s.label, s.age))
    .map((s) => ({
      kind: "option" as const,
      key: s.path,
      label: s.label,
      figures: figuresOf(s),
    }));
}

export function sessionStatusText(
  total: number,
  query: string,
  visible: number,
): string {
  return cappedPanelStatusText(
    "session",
    total,
    visible,
    query,
    SESSION_ROWS_CAP,
    "in this folder",
  );
}
