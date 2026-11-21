const width = (row: readonly string[], column: number): number =>
  row[column].length;

export function reportTable(
  columns: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  if (rows.length === 0) return "";
  const widths = columns.map((column, index) =>
    Math.max(column.length, ...rows.map((row) => width(row, index))),
  );
  const line = (cells: readonly string[]): string =>
    cells
      .map((cell, index) =>
        index === cells.length - 1 ? cell : cell.padEnd(widths[index]!),
      )
      .join("  ")
      .trimEnd();
  return [line(columns), ...rows.map(line)].join("\n");
}

export const yesNo = (value: boolean): string => (value ? "yes" : "no");
