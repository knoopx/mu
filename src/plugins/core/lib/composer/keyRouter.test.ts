import { describe, expect, test } from "vitest";
import type { EventPayload } from "@gpuix/native";
import type { NativeRenderer } from "@gpuix/react";
import type { BandCursor, BandKeys } from "./panelCursor";
import type { ListStep } from "../ui/listNav";
import {
  composerFieldKey,
  composerGlobalKey,
  composerListKey,
  focusedIdOf,
  hasTextSelection,
  ownsFocused,
  type ComposerKeyContext,
} from "./keyRouter";
import {
  draftMode,
  pickMode,
  type ComposerEvent,
  type ComposerMode,
} from "./mode";
import { imageViewer } from "../ui/imageViewer";

const key = (name: string, ctrl = false, shift = false): EventPayload =>
  ({
    elementId: 0,
    eventType: "keyDown",
    key: name,
    keyChar: name.length === 1 ? name : "",
    modifiers: { ctrl, shift, alt: false, cmd: false },
    isHeld: false,
  }) as EventPayload;

interface Hand {
  sends: ComposerEvent[];
  opens: number;
  edits: number;
  deletes: number;
  aborts: number;
  picks: string[];
}

const hand = (): Hand => ({
  sends: [],
  opens: 0,
  edits: 0,
  deletes: 0,
  aborts: 0,
  picks: [],
});

// The keyboard stands in one element: the field, the panel band, or somewhere
// outside the composer. The route matching that element answers the press, and
// the window route behind it keeps its hands off.
type Keyboard = "field" | "band" | "outside";

function ctxOf(
  mode: ComposerMode,
  h: Hand,
  over: {
    handsRow?: boolean;
    keyboard?: Keyboard;

    fillsBand?: boolean;

    // A draft composer stands no band, so its context says so.
    band?: boolean;

    bandCursor?: BandCursor;

    panelKey?: (event: EventPayload) => boolean;
  } = {},
): ComposerKeyContext {
  const {
    handsRow = true,
    keyboard = "outside",
    fillsBand = false,
    band: bandOpen = true,
    bandCursor,
    panelKey,
  } = over;
  const bandFocused = keyboard === "band";
  const fieldFocused = keyboard === "field";
  const focusedId = bandFocused ? 7 : fieldFocused ? 9 : null;
  return {
    mode,
    panelOpen: bandOpen,
    panelFillsBand: fillsBand,
    isStreaming: false,
    value: "",
    count: 12,
    maxVisible: 10,
    send: (event) => void h.sends.push(event),
    pickActive: (intent) => void h.picks.push(intent),
    onAbort: () => void (h.aborts += 1),
    ...(handsRow
      ? {
          onOpen: () => void h.opens++,
          onEdit: () => void h.edits++,
          onDelete: () => void h.deletes++,
        }
      : {}),

    renderer: {
      getFocusedElementId: () => focusedId,
    } as unknown as NativeRenderer,
    listOwnsFocus: () => bandFocused,
    fieldOwnsFocus: () => fieldFocused,
    ...(bandCursor === undefined ? {} : { bandCursor }),
    ...(panelKey === undefined ? {} : { panelKey }),
  };
}

const filePanel = pickMode("file", "");

// A window chord is a global shortcut, and a global shortcut answers in the
// global scope only: the composer band holds the keyboard, and the press never
// travels to the window route.
describe("a global chord while a local scope holds the keyboard", () => {
  const todoPanel = pickMode("todo", "");

  test("the band's own panel answers the chord from its element", () => {
    const h = hand();
    let asked = 0;

    composerListKey(
      key("n", true),
      ctxOf(todoPanel, h, {
        keyboard: "band",
        panelKey: () => {
          asked += 1;
          return true;
        },
      }),
    );

    expect(asked).toBe(1);
    // The press is the panel's key, not a filter letter and not a row hand-out.
    expect(h.sends.filter((event) => event.type === "setQuery")).toEqual([]);
    expect(h.picks).toEqual([]);
  });

  test("the window route is told the chord is spent, even by a band that answers nothing", () => {
    const h = hand();

    const answered = composerGlobalKey(
      key("n", true),
      ctxOf(todoPanel, h, { keyboard: "band", panelKey: () => false }),
    );

    expect(answered).toBe(true);
    expect(h.sends).toEqual([]);
  });

  test("the chord answers when the keyboard stands outside the band", () => {
    const h = hand();

    const answered = composerGlobalKey(
      key("n", true),
      ctxOf(todoPanel, h, { keyboard: "outside" }),
    );

    expect(answered).toBe(false);
  });

  // The plain draft stands no panel, so nothing in front of the window answers
  // the window's own chord: one press starts a session.
  test("the plain draft leaves the window's chord to the window", () => {
    const h = hand();
    const ctx = ctxOf(draftMode(), h, {
      keyboard: "field",
      band: false,
      handsRow: false,
    });

    composerFieldKey(key("n", true), ctx);
    const answered = composerGlobalKey(key("n", true), ctx);

    expect(answered).toBe(false);
    expect(h.sends).toEqual([]);
  });

  test("a chord that is not the window's stays the band's own element's", () => {
    const h = hand();

    composerListKey(key("o", true), ctxOf(filePanel, h, { keyboard: "band" }));
    expect(h.opens).toBe(1);

    const answered = composerGlobalKey(
      key("o", true),
      ctxOf(filePanel, h, { keyboard: "band" }),
    );

    expect(answered).toBe(false);
  });
});

// The element route and the window route both see a keystroke of the composer;
// only the one holding the keyboard acts.
const bothRoutes: [
  (event: EventPayload, ctx: ComposerKeyContext) => void,
  (event: EventPayload, ctx: ComposerKeyContext) => void,
][] = [
  [composerListKey, composerGlobalKey],
  [composerGlobalKey, composerListKey],
  [composerFieldKey, composerGlobalKey],
  [composerGlobalKey, composerFieldKey],
];

describe("a panel whose filter is the draft", () => {
  test("a bare letter goes to the filter and hands out no row", () => {
    const h = hand();
    composerListKey(key("o"), ctxOf(filePanel, h));
    composerListKey(key("e"), ctxOf(pickMode("file", "o"), h));

    expect(h.opens).toBe(0);
    expect(h.edits).toBe(0);
    const queries = h.sends
      .filter((event) => event.type === "setQuery")
      .map((event) => (event as { query: string }).query);
    expect(queries).toEqual(["o", "oe"]);
  });

  test("the chords hand the row to the desktop, and to the editor", () => {
    const h = hand();
    composerListKey(key("o", true), ctxOf(filePanel, h, { keyboard: "band" }));
    composerListKey(key("e", true), ctxOf(filePanel, h, { keyboard: "band" }));
    expect(h.opens).toBe(1);
    expect(h.edits).toBe(1);
    expect(h.sends).toEqual([]);
  });

  test("the file panel's ctrl+o is the file's, not the op log's", () => {
    const h = hand();

    composerGlobalKey(key("o", true), ctxOf(filePanel, h));
    expect(h.opens).toBe(1);
    expect(h.sends.some((event) => event.type === "openPick")).toBe(false);
  });

  test("a panel that hands out no rows leaves the chord to the window", () => {
    const h = hand();

    composerGlobalKey(
      key("o", true),
      ctxOf(pickMode("model"), h, {
        handsRow: false,
      }),
    );
    expect(h.sends).toContainEqual({
      type: "openPick",
      target: "oplog",
    });
  });

  test("one row press answers once, whichever route holds the keyboard", () => {
    for (const [first, second] of bothRoutes) {
      const h = hand();
      const ctx = ctxOf(filePanel, h, {
        keyboard: first === composerFieldKey ? "field" : "band",
      });
      first(key("o", true), ctx);
      second(key("o", true), ctx);

      expect(h.opens).toBe(1);
      expect(h.sends).toEqual([]);
    }
  });

  test("Delete hands the row to the panel's own writer once per press", () => {
    const h = hand();
    const ctx = ctxOf(filePanel, h, { keyboard: "band" });
    composerListKey(key("delete"), ctx);
    composerGlobalKey(key("delete"), ctx);
    expect(h.deletes).toBe(1);

    composerListKey(key("delete"), ctx);
    composerGlobalKey(key("delete"), ctx);
    expect(h.deletes).toBe(2);
  });
});

describe("the draft's own chords, with the window behind them", () => {
  interface Writes {
    pastes: number;
    clears: number;
    follows: number;
    aborts: number;
  }

  const writes = (): Writes => ({
    pastes: 0,
    clears: 0,
    follows: 0,
    aborts: 0,
  });

  const draftOf = (w: Writes, streaming = false): ComposerKeyContext => ({
    ...ctxOf(draftMode(), hand(), { handsRow: false, keyboard: "field" }),
    panelOpen: false,
    isStreaming: streaming,
    onPaste: () => void (w.pastes += 1),
    onClear: () => void (w.clears += 1),
    onFollowUp: () => void (w.follows += 1),
    onAbort: () => void (w.aborts += 1),
  });

  test("one press pastes once, queues once, and clears once", () => {
    const w = writes();
    for (const name of ["v", "enter", "c"] as const) {
      const ctx = draftOf(w);
      const stroke = key(name, true);
      composerFieldKey(stroke, ctx);
      composerGlobalKey(stroke, ctx);
    }

    expect(w.pastes).toBe(1);
    expect(w.follows).toBe(1);
    expect(w.clears).toBe(1);
  });

  test("one Escape interrupts the run once", () => {
    const w = writes();
    const ctx = draftOf(w, true);
    composerFieldKey(key("escape"), ctx);
    composerGlobalKey(key("escape"), ctx);

    expect(w.aborts).toBe(1);
  });
});

describe("a panel chord over a standing panel", () => {
  test("the chord of the panel that stands closes it", () => {
    const h = hand();
    composerGlobalKey(
      key("k", true),
      ctxOf(pickMode("changes", ""), h, { fillsBand: true }),
    );
    expect(h.sends).toEqual([{ type: "close" }]);
  });

  test("another panel's chord opens that panel instead of closing this one", () => {
    const h = hand();

    composerGlobalKey(
      key("p", true),
      ctxOf(pickMode("changes", ""), h, { fillsBand: true }),
    );
    expect(h.sends).toEqual([{ type: "openPick", target: "file" }]);
  });

  test("one chord press answers once, whichever route holds the keyboard", () => {
    for (const [first, second] of bothRoutes) {
      const h = hand();
      const ctx = ctxOf(pickMode("file", ""), h, {
        keyboard: first === composerFieldKey ? "field" : "band",
      });
      first(key("p", true), ctx);
      second(key("p", true), ctx);
      expect(h.sends).toEqual([{ type: "close" }]);
    }
  });

  test("a panel that leaves the draft field open toggles on its own chord too", () => {
    const h = hand();
    composerGlobalKey(key("p", true), ctxOf(pickMode("file", ""), h));
    expect(h.sends).toEqual([{ type: "close" }]);
    const other = hand();
    composerGlobalKey(key("h", true), ctxOf(pickMode("file", ""), other));
    expect(other.sends).toEqual([{ type: "openPick", target: "session" }]);
  });

  test("the chord of the standing panel answers once, and no app chord rides along", () => {
    const h = hand();
    const ctx = ctxOf(pickMode("changes", ""), h, {
      keyboard: "band",
      fillsBand: true,
    });

    composerListKey(key("k", true), ctx);
    composerGlobalKey(key("k", true), ctx);

    expect(h.sends).toEqual([{ type: "close" }]);
  });
});

describe("a band that answers its own chord from its own element", () => {
  test("the push chord of the changes panel answers, and the file panel stays shut", () => {
    const h = hand();
    const pushes: string[] = [];
    const ctx: ComposerKeyContext = {
      ...ctxOf(pickMode("changes", ""), h, {
        keyboard: "band",
        fillsBand: true,
        handsRow: false,
      }),
      panelKey: (event) => {
        if (event.key !== "p" || event.modifiers?.ctrl !== true) return false;
        pushes.push("push");
        return true;
      },
    };

    composerListKey(key("p", true), ctx);
    composerGlobalKey(key("p", true), ctx);

    expect(pushes).toEqual(["push"]);
    expect(h.sends).toEqual([]);
  });

  test("a chord the standing panel leaves alone goes to the app", () => {
    const h = hand();
    const ctx: ComposerKeyContext = {
      ...ctxOf(pickMode("changes", ""), h, {
        keyboard: "band",
        fillsBand: true,
        handsRow: false,
      }),
      panelKey: () => false,
    };

    composerListKey(key("p", true), ctx);

    expect(h.sends).toEqual([{ type: "openPick", target: "file" }]);
  });
});

describe("a band with a list in the pane beside its rows", () => {
  const memories = pickMode("memories", "");

  interface Walked {
    focuses: BandKeys[];
    steps: ListStep[];
  }

  const walked = (): Walked => ({ focuses: [], steps: [] });

  const cursor = (w: Walked, held: boolean): BandCursor => ({
    rows: 4,
    held,
    focus: (target) => void w.focuses.push(target),
    step: (step) => void w.steps.push(step),
  });

  test("Tab hands the keyboard to the pane, and one press does it once", () => {
    const h = hand();
    const w = walked();
    const ctx = ctxOf(memories, h, {
      keyboard: "band",
      bandCursor: cursor(w, false),
    });
    composerListKey(key("tab"), ctx);
    composerGlobalKey(key("tab"), ctx);

    expect(w.focuses).toEqual(["pane"]);
    expect(h.sends).toEqual([]);
    expect(w.steps).toEqual([]);
  });

  test("Tab hands it back to the rows, and Tab is not path completion here", () => {
    const h = hand();
    const w = walked();
    const ctx = ctxOf(memories, h, {
      keyboard: "band",
      bandCursor: cursor(w, true),
    });
    composerListKey(key("tab"), ctx);
    composerGlobalKey(key("tab"), ctx);

    expect(w.focuses).toEqual(["list"]);

    expect(h.picks).toEqual([]);
  });

  test("the arrows walk the pane's list while it holds the keyboard", () => {
    const h = hand();
    const w = walked();
    const ctx = ctxOf(memories, h, {
      keyboard: "band",
      bandCursor: cursor(w, true),
    });
    for (const name of [
      "up",
      "down",
      "pageup",
      "pagedown",
      "home",
      "end",
    ] as const) {
      composerListKey(key(name), ctx);
      composerGlobalKey(key(name), ctx);
    }

    expect(w.steps).toEqual([
      "up",
      "down",
      "page-up",
      "page-down",
      "first",
      "last",
    ]);
    expect(h.sends).toEqual([]);
  });

  test("the arrows move the rows while the pane does not hold the keyboard", () => {
    const h = hand();
    const w = walked();
    const ctx = ctxOf(memories, h, {
      keyboard: "band",
      bandCursor: cursor(w, false),
    });
    composerListKey(key("down"), ctx);
    composerGlobalKey(key("down"), ctx);

    expect(w.steps).toEqual([]);
    expect(h.sends).toEqual([{ type: "move", delta: 1, count: 12 }]);
  });

  test("Enter still takes the row while the pane is walked", () => {
    const h = hand();
    const w = walked();
    const ctx = ctxOf(memories, h, {
      keyboard: "band",
      bandCursor: cursor(w, true),
    });
    composerListKey(key("enter"), ctx);
    expect(h.picks).toEqual(["commit"]);
    expect(w.steps).toEqual([]);
  });
});

describe("the way back out of a pane", () => {
  const inPane = pickMode("revset", "", [
    { target: "changes", index: 3, query: "READ" },
  ]);

  test("one Escape pops one level, whichever route holds the keyboard", () => {
    for (const [first, second] of bothRoutes) {
      const h = hand();
      const ctx = ctxOf(inPane, h, {
        keyboard: first === composerFieldKey ? "field" : "band",
      });
      first(key("escape"), ctx);
      second(key("escape"), ctx);
      expect(h.sends).toEqual([{ type: "close" }]);
    }
  });

  test("a focused list answering Escape leaves the window nothing to pop", () => {
    const h = hand();
    const ctx = ctxOf(inPane, h, { keyboard: "band" });
    composerListKey(key("escape"), ctx);
    composerGlobalKey(key("escape"), ctx);
    expect(h.sends).toEqual([{ type: "close" }]);
  });

  test("the next Escape is a press of its own and pops again", () => {
    const h = hand();
    const ctx = ctxOf(inPane, h);
    composerGlobalKey(key("escape"), ctx);
    composerGlobalKey(key("escape"), ctx);
    expect(h.sends).toEqual([{ type: "close" }, { type: "close" }]);
  });
});

// A running line and a standing band both want Escape, and one press answers one
// scope: the band that stands is the nearer one, so it walks back and leaves the
// run alone. The stop press is the one that finds the plain draft standing.
describe("Escape while the window runs something", () => {
  const running = (
    h: Hand,
    mode: ComposerMode,
    keyboard: Keyboard = "field",
  ): ComposerKeyContext => ({
    ...ctxOf(mode, h, { keyboard }),
    panelOpen: mode.kind !== "draft",
    isStreaming: true,
  });

  test("the draft standing stops the run once, and pops no band", () => {
    const h = hand();
    const ctx = running(h, draftMode());

    composerFieldKey(key("escape"), ctx);
    composerGlobalKey(key("escape"), ctx);

    expect(h.aborts).toBe(1);
    expect(h.sends).toEqual([]);
  });

  for (const route of [
    ["the field", composerFieldKey, composerGlobalKey],
    ["the band's own list", composerListKey, composerGlobalKey],
  ] as const) {
    const [where, first, second] = route;
    test(`a command line still running holds the band under Escape from ${where}`, () => {
      const h = hand();
      const ctx = running(
        h,
        pickMode("shell", "bun test"),
        first === composerFieldKey ? "field" : "band",
      );

      first(key("escape"), ctx);
      second(key("escape"), ctx);

      // The band's own way back, exactly as its hint row spells it.
      expect(h.sends).toEqual([{ type: "close" }]);
      expect(h.aborts).toBe(0);
    });
  }

  test("the window route outside the composer holds the band under Escape too", () => {
    const h = hand();
    const ctx = running(h, pickMode("shell", "bun test"), "outside");

    composerGlobalKey(key("escape"), ctx);

    // The keyboard stands in the main window, but the band is still the nearer
    // scope: it walks back, and the run behind it is left alone.
    expect(h.sends).toEqual([{ type: "close" }]);
    expect(h.aborts).toBe(0);
  });

  test("a pane pops one level under a running turn, and stops nothing", () => {
    const h = hand();
    const inPane = pickMode("revset", "", [
      { target: "changes", index: 3, query: "READ" },
    ]);
    const ctx = running(h, inPane, "band");

    composerListKey(key("escape"), ctx);
    composerGlobalKey(key("escape"), ctx);

    expect(h.sends).toEqual([{ type: "close" }]);
    expect(h.aborts).toBe(0);
  });

  test("the press that leaves the draft standing is the one that stops the run", () => {
    const h = hand();

    composerFieldKey(key("escape"), running(h, pickMode("shell", "bun test")));
    expect(h.sends).toEqual([{ type: "close" }]);
    expect(h.aborts).toBe(0);

    composerFieldKey(key("escape"), running(h, draftMode()));
    expect(h.aborts).toBe(1);
  });

  test("with nothing running, the band's Escape goes back to the draft", () => {
    const h = hand();
    const ctx = ctxOf(pickMode("shell", "bun test"), h, { keyboard: "field" });

    composerFieldKey(key("escape"), ctx);

    expect(h.aborts).toBe(0);
    expect(h.sends).toEqual([{ type: "close" }]);
  });
});

describe("a keystroke the picture holds", () => {
  const running = (h: Hand): ComposerKeyContext => ({
    ...ctxOf(draftMode(), h, { handsRow: false }),
    panelOpen: false,
    isStreaming: true,
  });

  test("the composer answers nothing while a picture stands up front", () => {
    const h = hand();
    const ctx = running(h);
    imageViewer.open({ src: "data:a", title: "a.png", detail: "png · 1 kB" });

    expect(imageViewer.holds()).toBe(true);
    composerGlobalKey(key("escape"), ctx);
    composerFieldKey(key("escape"), ctx);
    expect(imageViewer.isOpen()).toBe(true);
    expect(h.aborts).toBe(0);
    expect(h.sends).toEqual([]);

    expect(imageViewer.press("escape")).toBe(true);
    expect(imageViewer.isOpen()).toBe(false);
  });

  test("Escape still stops the turn on a press no picture answered", () => {
    const h = hand();
    expect(imageViewer.isOpen()).toBe(false);
    composerGlobalKey(key("escape"), running(h));
    expect(h.aborts).toBe(1);
  });
});

// The draft composer a panel stands is the composer itself: no band, the field
// holds the keyboard, and the panel answers its own chord from that element.
describe("a draft composer a panel stands", () => {
  const drafting: ComposerMode = {
    kind: "compose",
    target: "todo",
    query: "half a thought",
    under: [{ target: "todo", index: 0, query: "" }],
  };

  const atTheLine = (
    h: Hand,
    panelKey?: (event: EventPayload) => boolean,
  ): ComposerKeyContext =>
    ctxOf(drafting, h, { keyboard: "field", band: false, panelKey });

  test("its own ctrl+n answers once, and the window starts no session", () => {
    const h = hand();
    let asked = 0;
    const ctx = atTheLine(h, (event) => {
      if (event.key !== "n" || event.modifiers?.ctrl !== true) return false;
      asked += 1;
      return true;
    });

    composerFieldKey(key("n", true), ctx);
    composerGlobalKey(key("n", true), ctx);

    expect(asked).toBe(1);
    expect(h.sends).toEqual([]);
    expect(h.picks).toEqual([]);
  });

  test("the chord that opened the panel closes the draft composer back to it", () => {
    const h = hand();
    composerFieldKey(key("o", true, true), atTheLine(h));
    expect(h.sends).toEqual([{ type: "close" }]);
  });

  test("the chord of another panel opens that panel instead", () => {
    const h = hand();
    composerFieldKey(key("p", true), atTheLine(h));
    expect(h.sends).toEqual([{ type: "openPick", target: "file" }]);
  });

  test("one Escape closes the draft composer, and no second route rides along", () => {
    const h = hand();
    const ctx = atTheLine(h);

    composerFieldKey(key("escape"), ctx);
    composerGlobalKey(key("escape"), ctx);

    expect(h.sends).toEqual([{ type: "close" }]);
  });

  test("Enter hands out no row: the line is the draft composer's own answer", () => {
    const h = hand();
    const ctx = atTheLine(h);

    composerFieldKey(key("enter"), ctx);
    composerGlobalKey(key("enter"), ctx);

    expect(h.picks).toEqual([]);
    expect(h.sends).toEqual([]);
  });

  test("a bare letter is the line's own: the router writes no filter for it", () => {
    const h = hand();
    const ctx = atTheLine(h);

    composerFieldKey(key("t"), ctx);
    composerGlobalKey(key("t"), ctx);

    expect(h.sends).toEqual([]);
    expect(h.picks).toEqual([]);
  });
});

// Where the keyboard stands and what is selected under the caret are both round
// trips to the thread that draws, and both are asked from the press that weighs
// them. A thread too busy to answer says nothing, and a throw on the way would
// land on the thread that draws — so neither question is allowed to throw.
describe("a renderer that cannot answer where the keyboard stands", () => {
  const rendererOf = (answers: Record<string, unknown>): NativeRenderer =>
    answers as unknown as NativeRenderer;

  test("the renderer hands back the element the keyboard stands in", () => {
    const renderer = rendererOf({ getFocusedElementId: () => 12 });

    expect(focusedIdOf(renderer)).toBe(12);
  });

  test("a renderer that says nothing leaves the press nothing in front of it", () => {
    const quiet = rendererOf({ getFocusedElementId: () => undefined });

    expect(focusedIdOf(quiet)).toBeNull();
  });

  test("a renderer with no way to answer leaves the press nothing in front of it", () => {
    expect(focusedIdOf(rendererOf({}))).toBeNull();
  });

  test("a renderer that throws on the question throws nothing back", () => {
    const busy = rendererOf({
      getFocusedElementId: () => {
        throw new Error("the drawing thread is busy");
      },
    });

    expect(focusedIdOf(busy)).toBeNull();
  });

  test("a node that was never captured owns nothing, whatever the renderer says", () => {
    expect(ownsFocused(null, 12)).toBe(false);
    expect(ownsFocused(12, null)).toBe(false);
    expect(ownsFocused(12, 12)).toBe(true);
  });
});

describe("what is selected under the caret", () => {
  const rendererOf = (answers: Record<string, unknown>): NativeRenderer =>
    answers as unknown as NativeRenderer;

  test("a selection is a selection", () => {
    expect(
      hasTextSelection(rendererOf({ getSelectedText: () => "words" })),
    ).toBe(true);
  });

  test("nothing selected is no selection", () => {
    expect(hasTextSelection(rendererOf({ getSelectedText: () => "" }))).toBe(
      false,
    );
    expect(
      hasTextSelection(rendererOf({ getSelectedText: () => undefined })),
    ).toBe(false);
    expect(hasTextSelection(rendererOf({}))).toBe(false);
  });

  test("a renderer that throws on the question throws nothing back", () => {
    const busy = rendererOf({
      getSelectedText: () => {
        throw new Error("the drawing thread is busy");
      },
    });

    expect(hasTextSelection(busy)).toBe(false);
  });
});
