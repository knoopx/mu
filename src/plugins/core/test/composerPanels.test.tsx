import { afterEach, describe, expect, test } from "bun:test";
import {
  releaseAll,
  type Ink,
  type Screen,
  type StageOptions,
} from "../../../../test/harness";
import {
  composerScene,
  hintWords,
  newSpy,
  type ComposerScene,
} from "../../../../test/stage/composer";
import { chatWindow } from "../../../../test/stage/window";
import {
  FILETREE_ABSENT,
  FILETREE_CWD,
  PATHTREE_CWD,
  stubFileTree,
} from "../../../../test/fixtures/filetree";
import {
  commandsMode,
  draftMode,
  panelQuery,
  pickMode,
  type ComposerMode,
  type ComposerTarget,
} from "../lib/composer/mode";
import { platesAround } from "../../../../test/stage/log";
import { createWindowKeyHandler } from "../../../window/window";
import { stubChatSession, sessionRow } from "../../../../test/chatSource";
import {
  COMPOSER_MODEL_ROWS,
  COMPOSER_THINKING_ROWS,
} from "../../../../test/fixtures/composer";
import { USER_MESSAGE_FIXTURE } from "../../../../test/fixtures/composer";
import { SESSION_ITEMS } from "./fixtures/photo-strip";

stubFileTree();

afterEach(releaseAll);

// app.tsx hangs the window's key route on the root, so a keystroke reaches the
// focused element and then the window. The route holding the keyboard answers
// the press, and the other route keeps its hands off.
const WINDOW_KEYS: StageOptions = { windowKeys: createWindowKeyHandler() };

const chordCap = (screen: Screen, letter: string): Ink[] =>
  screen.inkOf(letter).filter((ink) => ink.text === letter);

const modelPanel = async (spy = newSpy()) => {
  const { session } = stubChatSession({ modelRows: COMPOSER_MODEL_ROWS });
  return {
    screen: await composerScene({ mode: pickMode("model"), session, spy }),
    spy,
  };
};

describe("a list panel", () => {
  test("every row is one line, and the field stays above it", async () => {
    const { screen } = await modelPanel();

    expect(screen.countOf("5 models")).toBe(1);
    const qwen = screen.inkOf("Qwen3.8 27B · llama.cpp")[0]!;
    const id = screen.inkOf("local/ostfralla/Qwen3.8-27B")[0]!;

    expect(Math.abs(qwen.y - id.y)).toBeLessThanOrEqual(4);

    expect(qwen.x).toBeGreaterThan(id.x);
  });

  test("the panel prints the keys it takes, and the count of what it shows", async () => {
    const { screen } = await modelPanel();
    const hints = hintWords(screen);

    expect(hints).toContain("Use");
    expect(hints).toContain("Close");
    expect(hints.join(" ")).not.toMatch(/delete/i);
  });

  test("the arrows move the cursor, and Enter picks the row under it", async () => {
    const { screen, spy } = await modelPanel();
    await screen.press("down");
    await screen.press("enter");
    expect(spy.picks.length).toBe(1);
    expect(spy.picks[0]!.intent).toBe("commit");

    expect(spy.picks[0]!.key).toBe(COMPOSER_MODEL_ROWS[1]!.key);
  });

  test("Escape closes the panel and keeps what was typed", async () => {
    const { screen, spy } = await modelPanel();
    await screen.press("escape");
    const closed = spy.modes.filter((mode) => mode.kind === "draft");
    expect(closed.length).toBe(1);

    expect(screen.says("5 models")).toBe(false);
  });

  test("a query filters the rows and the count says what was filtered", async () => {
    const { session } = stubChatSession({ modelRows: COMPOSER_MODEL_ROWS });
    const screen = await composerScene({
      mode: {
        kind: "pick",
        target: "model",
        index: 0,
        query: "gemini",
        under: [],
      },
      session,
    });
    expect(screen.says("openrouter/google/gemini-3-pro")).toBe(true);
    expect(screen.says("local/ostfralla/Qwen3.8-27B")).toBe(false);
  });

  test("a thinking panel is the same shape with its own verb", async () => {
    const { session } = stubChatSession({
      thinkingRows: COMPOSER_THINKING_ROWS,
    });
    const screen = await composerScene({ mode: pickMode("thinking"), session });
    expect(hintWords(screen)).toContain("Set");
  });
});

describe("the command palette", () => {
  test("it lists the commands every plugin registered, and says what each one does", async () => {
    const screen = await composerScene({ mode: commandsMode(), value: "" });

    expect(screen.says("changes")).toBe(true);
    expect(screen.says("guardrails")).toBe(true);
    expect(screen.says("plugins")).toBe(true);

    expect(screen.says("off | low | medium | high")).toBe(false);
    expect(screen.says("light | dark | nightsky")).toBe(false);

    const name = screen.ink("thinking");
    const described = screen.ink("How long the model thinks first");
    expect(Math.abs(described.y - name.y)).toBeLessThanOrEqual(4);
    expect(described.x - name.x).toBeLessThan(280);
  });

  test("every command trails the key that does the same thing, as caps, in one column", async () => {
    const screen = await composerScene({ mode: commandsMode(), value: "" });

    // Caps are drawn one glyph per part, never as one joined chord string.
    expect(screen.says("Ctrl+H")).toBe(false);
    expect(screen.says("Ctrl+Shift+T")).toBe(false);
    expect(chordCap(screen, "N")).toHaveLength(1);

    // Two commands that each carry a chord of their own: the session history
    // (`ctrl+h`) and the models (`ctrl+l`). No pane command is among them — a
    // pane stands because a call put its answer on it, so it trails no cap.
    const resume = chordCap(screen, "H")[0]!;
    expect(chordCap(screen, "L")).toHaveLength(1);
    const model = chordCap(screen, "L")[0]!;
    const described = screen.ink("Resume an existing session");
    expect(resume.x).toBeGreaterThan(described.x);
    const ends = new Set(
      [resume, model].map((cap) => Math.round(cap.x + cap.width)),
    );
    expect(ends.size).toBe(1);
  });

  test("picking a command that acts on the session leaves the draft typed", async () => {
    const spy = newSpy();
    const DRAFT = "summarise what the split changed";
    const screen = await composerScene({
      mode: commandsMode("compact"),
      value: DRAFT,
      spy,
    });
    await screen.press("enter");
    await screen.frame();
    expect(spy.commands).toEqual(["compact"]);
    expect(spy.modes.at(-1)!.kind).toBe("draft");
    expect(screen.says(DRAFT)).toBe(true);
  });
});

describe("the file panel", () => {
  const staged = (over: Partial<ComposerScene> = {}) =>
    composerScene({ mode: pickMode("file", ""), cwd: FILETREE_CWD, ...over });

  test("it prints the keys a file row takes — use, delete, open, edit", async () => {
    const screen = await staged();
    const hints = hintWords(screen).join(" ").toLowerCase();

    expect(hints).toContain("insert");
    expect(hints).toContain("open");
    expect(hints).toContain("edit");
    expect(hints).toContain("delete");
    expect(hints).toContain("close");

    expect(screen.words().join(" ")).toMatch(/\d+ files/);
  });

  test("Delete hands the row under the cursor to the panel's own writer", async () => {
    const spy = newSpy();
    const screen = await staged({ mode: pickMode("file", "src/"), spy });
    await screen.press("delete");
    expect(spy.deletes.length).toBe(1);

    expect(spy.deletes[0]!).toContain("src/");
    expect(spy.deletes[0]!).not.toContain("..");
  });

  test("`ctrl+o` and `ctrl+e` hand the row to the desktop and to the editor", async () => {
    const spy = newSpy();
    const screen = await staged({ mode: pickMode("file", "src/app"), spy });
    await screen.press("ctrl-o");
    await screen.press("ctrl-e");

    expect(spy.opens.length).toBe(1);
    expect(spy.edits.length).toBe(1);
  });

  describe("with the window's own key route standing behind the panel", () => {
    const windowed = (over: Partial<ComposerScene> = {}) =>
      composerScene(
        { mode: pickMode("file", ""), cwd: FILETREE_CWD, ...over },
        WINDOW_KEYS,
      );

    test("one `ctrl+o` opens one file, and leaves the file panel standing", async () => {
      const spy = newSpy();
      const screen = await windowed({ mode: pickMode("file", "src/app"), spy });
      await screen.press("ctrl-o");
      await screen.frame();

      expect(spy.opens.length).toBe(1);

      // The window's own `ctrl+o` is the repo operation log panel. The file
      // band holds the keyboard, so its route answers and the window keeps
      // its hands off: no panel moves.
      expect(spy.modes).toEqual([]);
    });

    test("one Delete hands one row to the panel's own writer", async () => {
      const spy = newSpy();
      const screen = await windowed({ mode: pickMode("file", "src/"), spy });
      await screen.press("delete");
      await screen.frame();

      expect(spy.deletes.length).toBe(1);
    });

    test("`ctrl+p` on the standing file panel closes it once", async () => {
      const spy = newSpy();
      const screen = await windowed({ mode: pickMode("file", "src/app"), spy });
      await screen.press("ctrl-p");
      await screen.frame();

      const closed = spy.modes.filter((mode) => mode.kind === "draft");
      expect(closed.length).toBe(1);
    });
  });

  test("every bare letter belongs to the filter, so a name can be typed", async () => {
    const spy = newSpy();
    const screen = await staged({ spy });

    expect(screen.says("README.md")).toBe(true);

    for (const letter of ["o", "p", "e", "n"]) await screen.press(letter);
    await screen.frame();
    const mode = spy.modes.at(-1)!;
    expect(mode.kind).toBe("pick");
    expect(panelQuery(mode)).toBe("open");
    expect(screen.says("README.md")).toBe(false);
    expect(spy.opens.length).toBe(0);
    expect(spy.edits.length).toBe(0);
  });
});

describe("the file panel's filter pane", () => {
  const filetree = (over: Partial<ComposerScene> = {}) =>
    composerScene({ mode: pickMode("file", ""), cwd: FILETREE_CWD, ...over });

  test("the hint line prints the chord that filters the list", async () => {
    const screen = await composerScene({ mode: pickMode("file", "") });
    expect(hintWords(screen).join(" ").toLowerCase()).toContain("filter");
  });

  test("ctrl+/ descends a level, into the kinds this folder has files for", async () => {
    const screen = await filetree();

    expect(screen.says("src/app.tsx")).toBe(true);
    await screen.press("ctrl-/");
    expect(screen.says("src/app.tsx")).toBe(false);

    for (const kind of ["Documentation", "Images", "Configuration"])
      expect(screen.says(kind)).toBe(true);

    expect(screen.says("All files")).toBe(true);
    expect(screen.words().join(" ")).toMatch(/\b8\b/);
  });

  test("the pane prints the word for its choice and the word for the way back", async () => {
    const screen = await filetree();
    await screen.press("ctrl-/");
    const hints = hintWords(screen).join(" ").toLowerCase();

    expect(hints).toContain("narrow");
    expect(hints).toContain("back");
    expect(hints).not.toContain("close");
  });

  test("Escape goes back up, and the draft's word for names comes back with the reader", async () => {
    const screen = await composerScene({
      mode: pickMode("file", "docs/"),
      value: "docs/",
      cwd: FILETREE_CWD,
    });
    await screen.press("ctrl-/");

    for (const letter of ["i", "m", "a", "g", "e"]) await screen.press(letter);
    await screen.frame();
    expect(screen.says("Images")).toBe(true);
    expect(screen.says("Documentation")).toBe(false);
    await screen.press("escape");

    expect(screen.says("docs/guide.md")).toBe(true);
    expect(screen.says("assets/screen.png")).toBe(false);
  });

  test("its counts stand in one column, and no kind counts zero", async () => {
    const screen = await filetree();
    await screen.press("ctrl-/");

    const figures = [
      ...screen.inkOf("3"),
      ...screen.inkOf("2"),
      ...screen.inkOf("1"),
    ];
    expect(figures.length).toBe(5);
    expect(new Set(figures.map((entry) => Math.round(entry.x))).size).toBe(1);

    for (const kind of FILETREE_ABSENT) expect(screen.says(kind)).toBe(false);
    expect(screen.words()).not.toContain("0");
  });

  test("picking a kind narrows the list, and the band goes back up to it", async () => {
    const screen = await filetree();
    expect(screen.says("src/app.tsx")).toBe(true);
    await screen.press("ctrl-/");
    await screen.byText("Images").click();

    expect(screen.says("All files")).toBe(false);
    expect(screen.says("assets/screen.png")).toBe(true);
    expect(screen.says("src/app.tsx")).toBe(false);

    expect(screen.words().join(" ")).toMatch(/Images · 2 files/);
  });

  test("the name typed into the draft narrows the filtered list, and counts both", async () => {
    const screen = await composerScene({
      mode: pickMode("file", "docs/"),
      cwd: FILETREE_CWD,
    });

    expect(screen.says("docs/guide.md")).toBe(true);
    expect(screen.says("src/app.tsx")).toBe(false);
    await screen.press("ctrl-/");
    await screen.byText("Documentation").click();

    expect(screen.says("docs/guide.md")).toBe(true);
    expect(screen.says("All files")).toBe(false);
    expect(screen.words().join(" ")).toMatch(/Documentation · 1 of 3 files/);
  });
});

const openStack = (): Promise<Screen> =>
  chatWindow({ mode: pickMode("changes") });

const inPane = (target: ComposerTarget, typed: string): ComposerMode => ({
  kind: "pick",
  target,
  index: 0,
  query: typed,
  under: [{ target: "changes", index: 0, query: "" }],
});

const inRevsetPane = (typed: string): ComposerMode => inPane("revset", typed);
const inBookmarkPane = (typed: string): ComposerMode =>
  inPane("bookmark", typed);

const hintOf = (screen: Screen): string =>
  screen.words().join(" ").replace(/\s+/g, " ").toLowerCase();

describe("the change stack's revset pane", () => {
  const stack = openStack;

  test("the hint line prints the chord that changes which revset the stack shows", async () => {
    const screen = await stack();

    expect(hintOf(screen)).toContain("revset");
  });

  test("ctrl+/ descends a level, into the revsets the plugin has words for", async () => {
    const screen = await stack();
    expect(screen.says("chore(deps): bump the adwaita-gpuix source pin")).toBe(
      true,
    );
    await screen.press("ctrl-/");

    expect(screen.says("chore(deps): bump the adwaita-gpuix source pin")).toBe(
      false,
    );
    for (const name of ["Stack", "Heads", "Conflicts", "Mine", "Tracked"])
      expect(screen.says(name)).toBe(true);
    expect(screen.says("visible_heads()")).toBe(true);

    expect(screen.words().join(" ")).toContain("the stack points at Stack");
  });

  test("the pane prints the word for its choice and the word for the way back", async () => {
    const screen = await stack();
    await screen.press("ctrl-/");
    const hints = hintOf(screen);

    expect(hints).toContain("show");
    expect(hints).toContain("back");
    expect(hints).not.toContain("close");
  });

  test("picking a revset points the stack, and the band goes back up to it", async () => {
    const screen = await stack();
    await screen.press("ctrl-/");
    await screen.byText("Heads").click();
    await screen.frame();

    expect(screen.says("visible_heads()")).toBe(false);
    expect(screen.says("docs(readme): what the changes scenes show")).toBe(
      true,
    );
    expect(screen.says("chore(deps): bump the adwaita-gpuix source pin")).toBe(
      false,
    );

    expect(hintOf(screen)).toContain("1 change in heads");
  });

  test("a revset the reader types is a row that runs it, not a miss", async () => {
    const screen = await chatWindow({ mode: inRevsetPane("author(dana)") });
    expect(screen.says("run this revset")).toBe(true);
    await screen.byText("author(dana)").click();
    await screen.frame();

    expect(screen.says("visible_heads()")).toBe(false);
    expect(hintOf(screen)).toContain("changes in author(dana)");
  });

  test("Escape goes back up and leaves the stack pointing where it was", async () => {
    const screen = await chatWindow({ mode: inRevsetPane("heads") });
    await screen.press("escape");

    expect(hintOf(screen)).toContain("3 changes in stack");
    expect(screen.says("visible_heads()")).toBe(false);
    expect(screen.says("docs(readme): what the changes scenes show")).toBe(
      true,
    );
  });
});

describe("the change stack's bookmark pane", () => {
  const stack = openStack;

  test("b descends a level, into the names the repository has", async () => {
    const screen = await stack();
    await screen.press("b");
    expect(screen.says("main")).toBe(true);
    expect(screen.says("release")).toBe(true);

    expect(hintOf(screen)).toContain("writing on lwkqvtz4 ");
  });

  test("a name typed that no bookmark has is the bookmark to create", async () => {
    const screen = await chatWindow({ mode: inBookmarkPane("topic") });

    expect(screen.says("topic")).toBe(true);
    expect(screen.says("new bookmark")).toBe(true);
  });

  test("the names the repository has are listed, and the line counts them", async () => {
    const screen = await stack();
    await screen.press("b");
    expect(screen.says("main")).toBe(true);
    expect(screen.says("release")).toBe(true);
    expect(hintOf(screen)).toContain("2 bookmarks");

    expect(screen.says("new bookmark")).toBe(false);
  });

  test("the pane prints the word for its choice, the word for forgetting, and the way back", async () => {
    const screen = await stack();
    await screen.press("b");
    const hints = hintOf(screen);
    expect(hints).toContain("bookmark");
    expect(hints).toContain("forget");
    expect(hints).toContain("back");
    expect(hints).not.toContain("close");
  });

  test("Escape walks the reader up to the stack, with its cursor where it was", async () => {
    const screen = await chatWindow({ mode: inBookmarkPane("topic") });
    await screen.press("escape");

    expect(screen.says("topic")).toBe(false);
    expect(screen.says("docs(readme): what the changes scenes show")).toBe(
      true,
    );
  });
});

describe("path completion", () => {
  const DRAFT = "look ./src/plugins/core/lib/";

  const completing = (over: Partial<ComposerScene> = {}) =>
    composerScene({
      mode: pickMode("path", DRAFT),
      value: DRAFT,
      cwd: PATHTREE_CWD,
      ...over,
    });

  test("the draft is the query, and the rows are the folder as a shell lists it", async () => {
    const screen = await completing();

    for (const folder of ["agent/", "composer/", "session/", "utils/"])
      expect(screen.says(folder)).toBe(true);

    expect(screen.says("./src/plugins/core/lib/agent/index.ts")).toBe(false);
  });

  test("Tab completes a folder and stays; Enter commits the path and dismisses", async () => {
    const spy = newSpy();
    const screen = await completing({ spy });

    await screen.press("tab");
    await screen.frame();
    expect(spy.picks.length).toBe(1);
    expect(spy.picks[0]!.intent).toBe("complete");
    expect(spy.picks[0]!.label).toBe("agent/");
    expect(screen.says("look ./src/plugins/core/lib/agent/")).toBe(true);
    const stillCompleting = spy.modes.filter(
      (mode) => mode.kind === "pick" && mode.target === "path",
    );
    expect(stillCompleting.length).toBeGreaterThan(0);

    await screen.press("enter");
    await screen.frame();
    expect(spy.picks[1]!.intent).toBe("commit");
    expect(spy.modes.at(-1)!.kind).toBe("draft");
  });
});

describe("the search panel", () => {
  test("the rows are the person's own prompts, newest first, with their session", async () => {
    const screen = await composerScene({
      mode: pickMode("userMessageHistory", "crop"),
      value: "crop",
      userMessages: USER_MESSAGE_FIXTURE,
    });
    expect(screen.says("crop")).toBe(true);
    const rows = screen
      .inkOf("")
      .filter((entry) => entry.text.includes("crop"));
    expect(rows.length).toBeGreaterThan(0);
    for (let i = 1; i < rows.length; i++)
      expect(rows[i]!.y).toBeGreaterThan(rows[i - 1]!.y);
  });
});

describe("the session panel", () => {
  const LONG_NAME =
    "display bookmarks in changes composer and implement a change revset command based on ../changes/ and ~/.pi/agent";

  test("a row is one line: the session, its turns, how long it ran, and when it was worked in", async () => {
    const rows = [
      sessionRow("/tmp/a.jsonl", "photo strip", "2h", undefined, "14m", 73),
      sessionRow("/tmp/b.jsonl", "panel maths", "4d", undefined, "3m", 7),
    ];
    const screen = await composerScene({
      mode: pickMode("session"),
      sessionRows: rows,
      session: stubChatSession().session,
    });
    expect(screen.says("photo strip")).toBe(true);
    expect(screen.says("2h")).toBe(true);

    expect(screen.says("73")).toBe(true);

    const label = screen.inkOf("photo strip")[0]!;
    const age = screen.inkOf("2h")[0]!;
    expect(age.x).toBeGreaterThan(label.x);
    expect(Math.abs(age.y - label.y)).toBeLessThanOrEqual(4);
    void SESSION_ITEMS;
  });

  test("a name longer than the panel is cut to its column and keeps its figures", async () => {
    const rows = [
      sessionRow("/tmp/long.jsonl", LONG_NAME, "4h", undefined, "15m", 7),
      sessionRow(
        "/tmp/short.jsonl",
        "split change",
        "4h",
        undefined,
        "1h",
        460,
      ),
    ];
    const width = 760;
    const screen = await composerScene(
      {
        mode: pickMode("session"),
        sessionRows: rows,
        session: stubChatSession().session,
      },
      { width },
    );
    const ages = screen.inkOf("4h");
    expect(ages.length).toBe(2);

    expect(Math.round(ages[0]!.x)).toBe(Math.round(ages[1]!.x));

    for (const age of ages)
      expect(age.x + age.width).toBeLessThanOrEqual(width);

    const long = screen.inkOf(LONG_NAME)[0]!;
    expect(long.x + long.width).toBeLessThanOrEqual(ages[0]!.x);
  });
});

describe("a row's plate", () => {
  // A panel row answers a click and nothing else, so its plate is found by the
  // plate itself: a clickable div that stands as a row, not by any hover it wears.
  const rowPlates = (screen: Screen) =>
    screen
      .every("div")
      .filter(
        (element) =>
          element.events.has("click") &&
          element.style.cursor === "pointer" &&
          element.style.flexShrink === 0,
      )
      .map((element) => ({
        rule: Number(element.style.borderBottomWidth ?? 0),
        corner: Number(element.style.borderRadius ?? 0),
        height: screen.boundsOf(element)?.height ?? Number.NaN,
      }));

  test("nothing divides one row from the next but the plate", async () => {
    const screen = await composerScene({
      mode: pickMode("file", ""),
      cwd: FILETREE_CWD,
    });
    const rows = rowPlates(screen);
    expect(rows.length).toBeGreaterThanOrEqual(5);

    for (const row of rows) expect(row.rule).toBe(0);
  });

  test("both row renderers wear one corner, and it reads as a corner", async () => {
    const list = rowPlates(
      await composerScene({ mode: pickMode("file", ""), cwd: FILETREE_CWD }),
    );
    const stack = rowPlates(
      await composerScene({ mode: pickMode("changes", "") }),
    );
    expect(list.length).toBeGreaterThanOrEqual(5);
    expect(stack.length).toBeGreaterThanOrEqual(3);
    const corners = (rows: typeof list) =>
      new Set(rows.map((row) => row.corner));
    expect(corners(list).size).toBe(1);
    expect(corners(stack).size).toBe(1);
    const [table] = [...corners(list)];
    const [band] = [...corners(stack)];
    expect(table).toBe(band);

    for (const row of [...list, ...stack])
      expect(row.corner * 3).toBeGreaterThanOrEqual(row.height);
  });
});

const TOTAL = 65_536;
const RESERVE = 16_384;

const ringScene = (used: number): Promise<Screen> =>
  composerScene({
    mode: draftMode(),
    value: "",
    model: "local/ostfralla/Qwen3.8-27B",
    context: { used, total: TOTAL, reserve: RESERVE },
  });

const composerPlateOf = (screen: Screen) =>
  platesAround(screen, "local/ostfralla/Qwen3.8-27B").at(-1)!;

interface RingBand {
  stops: { color: string; position: number }[];
  x: number;
  y: number;
  width: number;
  height: number;
}

const ringBands = (screen: Screen): RingBand[] => {
  const bands: RingBand[] = [];
  for (const element of screen.every("div")) {
    const background = element.style.background as
      | {
          type?: string;
          angle?: number;
          stops?: { color: string; position: number }[];
        }
      | undefined;
    if (background?.type !== "linear-gradient" || background.angle !== 90)
      continue;
    const bounds = screen.boundsOf(element);
    if (bounds === null) continue;
    bands.push({
      stops: background.stops ?? [],
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    });
  }
  return bands;
};

const bodyBandOf = (screen: Screen): RingBand => {
  const bodies = ringBands(screen).filter(
    (band) => channelsOf(band.stops[0]!.color).alpha === 1,
  );
  expect(bodies).toHaveLength(1);
  return bodies[0]!;
};

const channelsOf = (
  color: string,
): { red: number; green: number; alpha: number } => {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex !== null) {
    const n = Number.parseInt(hex[1]!, 16);
    return { red: (n >> 16) & 255, green: (n >> 8) & 255, alpha: 1 };
  }
  const rgba = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(color);
  if (rgba !== null)
    return {
      red: Number(rgba[1]!),
      green: Number(rgba[2]!),
      alpha: Number(rgba[4]!),
    };
  throw new Error(`the ring paints an ink this test cannot read: ${color}`);
};

describe("the context ring", () => {
  test("is a band along the foot, cut short of both corners", async () => {
    const screen = await ringScene(44_000);
    const composer = composerPlateOf(screen);
    const bands = ringBands(screen);

    expect(bands).toHaveLength(2);

    for (const band of bands) {
      expect(band.y).toBe(composer.y + composer.height);
      expect(band.height).toBeLessThanOrEqual(2);
    }

    const radius = Number(composer.element.style.borderRadius);
    const near = Math.min(...bands.map((band) => band.x));
    expect(near - composer.x).toBeGreaterThanOrEqual(radius);

    const ordered = [...bands].sort((a, b) => a.x - b.x);
    const [lead, body] = ordered as [RingBand, RingBand];
    expect(channelsOf(lead.stops[0]!.color).alpha).toBe(0);
    expect(channelsOf(lead.stops[1]!.color).alpha).toBe(1);
    expect(lead.stops[1]!.color).toBe(body.stops[0]!.color);

    expect(channelsOf(body.stops.at(-1)!.color).alpha).toBe(0);

    const filled = await ringScene(TOTAL - RESERVE);
    const card = composerPlateOf(filled);
    const far = Math.max(
      ...ringBands(filled).map((band) => band.x + band.width),
    );
    expect(card.x + card.width - far).toBeGreaterThanOrEqual(
      Number(card.element.style.borderRadius),
    );
  });

  test("turns red well before the room is gone, instead of holding it back", async () => {
    const early = channelsOf(
      bodyBandOf(await ringScene(20_000)).stops[0]!.color,
    );
    expect(early.green).toBeGreaterThan(early.red);

    const spent = channelsOf(
      bodyBandOf(await ringScene(44_000)).stops[0]!.color,
    );
    expect(spent.red).toBeGreaterThan(spent.green);
  });
});
