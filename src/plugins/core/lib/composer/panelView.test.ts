import { describe, expect, test } from "vitest";

import type {
  ComposerPanelRow,
  ComposerPreviewSpec,
} from "../../components/composer/Composer";
import { pickMode, transition } from "./mode";
import { listPanelView, type ListPanelFacts } from "./panelView";

const rowsOf = (names: string[]): ComposerPanelRow[] =>
  names.map((name) => ({ kind: "option", key: name, label: name }));

const previewFor = (key: string): ComposerPreviewSpec => ({
  path: `${key}.md`,
  lines: [`the ${key} record`],
});

const facts = (over: Partial<ListPanelFacts> = {}): ListPanelFacts => ({
  target: "memories",
  rows: rowsOf(["alpha", "beta", "gamma"]),
  total: 9,
  statusText: "9 records · 4 nobody has stood behind",
  emptyText: "Nothing remembered here yet",
  error: "",
  previewOf: previewFor,
  ...over,
});

const data = (index: number) => ({ mode: { ...pickMode("memories"), index } });

describe("a list band's view", () => {
  test("the preview is the row the cursor stands on, and it walks when the cursor does", () => {
    const first = listPanelView(facts(), data(0));
    expect(first.preview).toEqual(previewFor("alpha"));

    const moved = listPanelView(facts(), {
      mode: transition(data(0).mode, { type: "move", delta: 1, count: 3 }),
    });
    expect(moved.preview).toEqual(previewFor("beta"));
  });

  test("the row the list draws and the row the preview reads are the same row", () => {
    const view = listPanelView(facts(), data(1));
    expect(view.rows?.[1]?.key).toBe("beta");
    expect(view.preview?.path).toBe("beta.md");
  });

  test("an empty list has rows and no preview at all", () => {
    const view = listPanelView(facts({ rows: [] }), data(0));
    expect(view.rows).toEqual([]);
    expect("preview" in view).toBe(false);
  });

  test("a panel that read no error brings no error field, and an empty one is no error", () => {
    for (const none of ["", undefined, null]) {
      const view = listPanelView(facts({ error: none }), data(0));
      expect("error" in view).toBe(false);
    }

    const broken = listPanelView(
      facts({ error: "the memory store is not open in this window" }),
      data(0),
    );
    expect(broken.error).toBe("the memory store is not open in this window");
  });

  test("the total and the status line ride the view, so the band says what the list holds", () => {
    const view = listPanelView(facts(), data(0));
    expect(view.total).toBe(9);
    expect(view.status?.message).toBe("9 records · 4 nobody has stood behind");
    expect(view.emptyText).toBe("Nothing remembered here yet");
  });

  test("a panel's own keys print beside the composer's in the hint line", () => {
    const view = listPanelView(
      facts({
        target: "symbols",
        keys: [{ id: "refs", kbds: ["ctrl+r"], desc: "references" }],
      }),
      { mode: pickMode("symbols") },
    );
    const described = (view.status?.hints ?? []).map((hint) => hint.desc);
    expect(described).toContain("references");
    expect(described).toContain("close");
  });

  test("what the panel brings itself rides beside the shared fields", () => {
    const view = listPanelView(facts(), data(1), {
      tall: true,
      listWidth: 320,
    });
    expect(view.tall).toBe(true);
    expect(view.listWidth).toBe(320);
    expect(view.rows?.length).toBe(3);
  });

  test("a panel that answers keys of its own is handed the row under the cursor", () => {
    const asked: string[] = [];
    const view = listPanelView(facts(), data(2), (cursor) => {
      asked.push(cursor);
      return { onKey: () => false };
    });
    expect(asked).toEqual(["gamma"]);
    expect(view.onKey).toBeInstanceOf(Function);
  });
});
