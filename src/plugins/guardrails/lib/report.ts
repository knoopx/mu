// One small table for a tool answer: columns across, rows beneath.

const cellWidth = (cells: readonly string[]): number =>
  cells.reduce((widest, cell) => Math.max(widest, cell.length), 0);

export function reportTable(
  columns: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  if (columns.length === 0 || rows.length === 0) return "";
  const widths = columns.map((column, at) =>
    Math.max(column.length, cellWidth(rows.map((row) => row[at] ?? ""))),
  );
  const line = (cells: readonly string[]): string =>
    cells
      .map((cell, at) => cell.padEnd(widths[at] ?? cell.length, " "))
      .join("  ")
      .trimEnd();
  return [
    line([...columns]),
    widths.map((width) => "-".repeat(width)).join("  "),
    ...rows.map((row) => line(columns.map((_, at) => row[at] ?? ""))),
  ].join("\n");
}
