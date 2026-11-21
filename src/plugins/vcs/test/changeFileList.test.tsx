import { afterEach, describe, expect, test } from "bun:test";
import { useRef, type JSX } from "react";
import { releaseAll, stage, type Screen } from "../../../../test/harness";
import { FilePane } from "../components/FilePane";
import { usePanelChrome } from "../../core/lib/composer/chrome";
import { PANEL_FILE_ROWS } from "../constants";
import { ROW_HEIGHT } from "../../core/lib/ui/tokens";
import type { PublicInstance } from "@gpuix/react";
import type { FileChange } from "adwaita-gpuix";

afterEach(releaseAll);

const FILE_COUNT = 85;
const listOf = (count: number): FileChange[] =>
  Array.from({ length: count }, (_, i) => ({
    status: "M",
    path: `src/plugins/${String(i).padStart(2, "0")}.ts`,
    insertions: 10 + i,
    deletions: 2,
  }));

const pathOf = (index: number): string =>
  `src/plugins/${String(index).padStart(2, "0")}.ts`;

function FilePaneScene({
  files,
  sel,
}: {
  files: readonly FileChange[];
  sel: number;
}): JSX.Element {
  const s = usePanelChrome();
  const listRef = useRef<PublicInstance | null>(null);
  return (
    <div
      style={{
        width: 900,
        height: 400,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={s.rowList(Math.min(files.length, PANEL_FILE_ROWS))}>
        <FilePane
          files={files}
          fileSel={sel}
          focused
          listRef={listRef}
          onSelect={() => undefined}
        />
      </div>
    </div>
  );
}

const paneRows = (screen: Screen) =>
  screen
    .inkOf("src/plugins/")
    .filter((entry) => Number.isFinite(entry.y))
    .sort((a, b) => a.y - b.y);

describe("the change panel's file pane", () => {
  test("the file under the cursor is painted, at the pane's last row", async () => {
    const last = FILE_COUNT - 1;
    const screen = await stage(
      <FilePaneScene files={listOf(FILE_COUNT)} sel={last} />,
    );
    const rows = paneRows(screen);
    expect(rows.length).toBe(PANEL_FILE_ROWS);
    const cursor = screen.inkOf(pathOf(last));
    expect(cursor.length).toBe(1);
    expect(Number.isFinite(cursor[0]!.y)).toBe(true);

    expect(cursor[0]!.y).toBe(rows[rows.length - 1]!.y);
  });

  test("every row of the box holds a file, and none of them repeats", async () => {
    const screen = await stage(
      <FilePaneScene files={listOf(FILE_COUNT)} sel={FILE_COUNT - 1} />,
    );
    const rows = paneRows(screen);

    expect(rows.length).toBe(PANEL_FILE_ROWS);
    for (let i = 1; i < rows.length; i++)
      expect(Math.round(rows[i]!.y - rows[i - 1]!.y)).toBe(ROW_HEIGHT);

    expect(new Set(rows.map((row) => row.text)).size).toBe(PANEL_FILE_ROWS);
  });

  test("a file list shorter than the box draws its files from the top", async () => {
    const screen = await stage(<FilePaneScene files={listOf(2)} sel={1} />);
    const rows = paneRows(screen);
    expect(rows.length).toBe(2);
    expect(Math.round(rows[1]!.y - rows[0]!.y)).toBe(ROW_HEIGHT);
    expect(rows[0]!.text).toBe(pathOf(0));
    expect(rows[1]!.text).toBe(pathOf(1));
  });
});
