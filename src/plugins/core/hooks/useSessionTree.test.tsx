import { describe, expect, test } from "bun:test";
import type { JSX, ReactNode } from "react";
import { createTestRoot } from "@gpuix/react/testing";
import { useSessionTree, type SessionTreeApi } from "./useSessionTree";
import type { TreeSnapshot } from "../lib/session/chatSession";
import {
  SESSION_TREE_FIXTURE,
  SESSION_TREE_LEAF_ID,
} from "../../../../test/fixtures/tree";

// One entry per render of the probe: the point the cursor stood on, and the
// points the panel drew. Reading the point rather than the number is the whole
// claim — a number means another row in the rows that came after it.
interface Sight {
  cursor: string;
  ids: string[];
}

let sights: Sight[] = [];
let api: SessionTreeApi | null = null;

function CursorProbe(props: {
  data: TreeSnapshot | null;
  enabled: boolean;
}): JSX.Element {
  const tree = useSessionTree({
    data: props.data,
    enabled: props.enabled,
    query: "",
    onNavigate: () => {},
  });
  api = tree;
  sights.push({
    cursor: tree.selected?.id ?? "<no row>",
    ids: tree.rows.map((row) => row.id),
  });
  return <div />;
}

interface Probe {
  show(node: ReactNode): void;
  close(): void;
}

const probe = (): Probe => {
  sights = [];
  api = null;
  const { render, unmount } = createTestRoot();
  return {
    show: (node) => render(node),
    close: () => {
      unmount();
      api = null;
    },
  };
};

const panel = (leafId: string, enabled = true): ReactNode => (
  <CursorProbe
    data={{ tree: SESSION_TREE_FIXTURE, leafId }}
    enabled={enabled}
  />
);

describe("the tree panel's cursor", () => {
  test("no render of the panel sees the cursor off the point the session stands on", () => {
    const stage = probe();
    stage.show(panel(SESSION_TREE_LEAF_ID));

    // Every render is a picture the panel is allowed to draw. A cursor placed
    // after the rows were drawn would leave a first render standing on the top
    // row, and opening the panel would show the cursor walk down the list.
    expect(sights.length).toBeGreaterThan(0);
    expect(sights.length).toBeLessThanOrEqual(2);
    for (const sight of sights) {
      expect(sight.cursor).toBe(SESSION_TREE_LEAF_ID);
    }
    stage.close();
  });

  test("a new point on the line moves the mark and leaves the cursor where it stood", () => {
    const stage = probe();
    stage.show(panel(SESSION_TREE_LEAF_ID));
    stage.show(panel("p22"));

    const last = sights.at(-1)!;
    expect(last.ids).toContain("p22");
    expect(last.ids).toContain(SESSION_TREE_LEAF_ID);
    expect(last.cursor).toBe(SESSION_TREE_LEAF_ID);
    stage.close();
  });

  test("the cursor walks to a point and stays on that point through a rebuild", () => {
    const stage = probe();
    stage.show(panel(SESSION_TREE_LEAF_ID));

    const walkedTo = sights[0]!.ids[2]!;
    api?.select(2);
    stage.show(panel(SESSION_TREE_LEAF_ID));

    expect(sights.at(-1)!.cursor).toBe(walkedTo);
    stage.close();
  });

  test("closing the panel and opening it again stands the cursor on the point the session stands on", () => {
    const stage = probe();
    stage.show(panel(SESSION_TREE_LEAF_ID));
    api?.select(0);
    stage.show(panel(SESSION_TREE_LEAF_ID));
    expect(sights.at(-1)!.cursor).toBe(sights[0]!.ids[0]!);

    stage.show(panel(SESSION_TREE_LEAF_ID, false));
    stage.show(panel(SESSION_TREE_LEAF_ID));
    expect(sights.at(-1)!.cursor).toBe(SESSION_TREE_LEAF_ID);
    stage.close();
  });
});
