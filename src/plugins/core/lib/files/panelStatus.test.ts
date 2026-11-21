import { describe, expect, test } from "bun:test";
import { ALL_FILES } from "./filters";
import {
  filePanelEmptyText,
  filePanelStatusText,
  type FilePanelStatus,
} from "./panelStatus";

const status = (over: Partial<FilePanelStatus> = {}): FilePanelStatus => ({
  filter: ALL_FILES,
  visible: 200,
  total: 1214,
  query: "",
  ...over,
});

describe("the line under the list", () => {
  test("an unfiltered list counts the folder and says nothing else", () => {
    expect(filePanelStatusText(status())).toBe("1214 files");
  });

  test("a filtered list names the kind in front of the count", () => {
    const line = filePanelStatusText(
      status({ filter: "images", visible: 12, total: 12 }),
    );
    expect(line).toBe("Images · 12 files");
  });

  test("a narrowed list counts what the name matched, and states the population", () => {
    const line = filePanelStatusText(
      status({ filter: "docs", visible: 3, total: 41, query: "gui" }),
    );
    expect(line).toBe("Documentation · 3 of 41 files");
  });

  test("the list says what it is empty of", () => {
    expect(filePanelEmptyText("images")).toBe("No images in this folder");
    expect(filePanelEmptyText("docs")).toBe("No documentation in this folder");
    expect(filePanelEmptyText(ALL_FILES)).toBe("No files in this folder");
  });
});
