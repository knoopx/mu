import type { ReactNode } from "react";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTestRoot } from "@gpuix/react/testing";
import { connectTest, type App, type Locator } from "@gpuix/react/automation";
import type { ElementBounds } from "@gpuix/native";
import type { WindowKeyEventHandler } from "@gpuix/native/host";
import type { TestElement, TestRenderer } from "@gpuix/native/testing";
import {
  AdwaitaProvider,
  TooltipProvider,
  type AccentKey,
  type ColorScheme,
} from "adwaita-gpuix";
import { useAdwaitaMuTheme } from "../src/plugins/core/lib/theme/adwaita";
import { MuProvider } from "../src/theme";

const STAGE_STATE = join(tmpdir(), "mu-stage-state");
const STAGE_CACHE = join(tmpdir(), "mu-stage-cache");

mkdirSync(STAGE_STATE, { recursive: true });
mkdirSync(STAGE_CACHE, { recursive: true });
process.env.XDG_STATE_HOME = STAGE_STATE;
process.env.XDG_CACHE_HOME = STAGE_CACHE;

const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 800;

const DEFAULT_SCHEME: ColorScheme = "nightsky";

export interface StageOptions {
  width?: number;
  height?: number;
  scheme?: ColorScheme;
  accent?: AccentKey | null;

  windowKeys?: WindowKeyEventHandler;
}

const SETTLE_CEILING = 12;
const SETTLE_STABLE_FRAMES = 2;
const SETTLE_MIN_FRAMES = 3;
const SETTLE_FLUSH_EVERY = 3;
const FRAME_MS = 16;

const turn = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

// Whether the tree moved between two frames, told by how many characters it
// holds outside the braille spinner cells. One native walk per frame, and no
// string built per word: the old fingerprint re-walked the retained element list
// and allocated a scrubbed copy of every word, which is what made every wait for
// a settled frame cost more than the frame it was waiting for.
const unbraille = (word: string): number => {
  let chars = 0;
  for (let at = 0; at < word.length; at += 1) {
    const code = word.charCodeAt(at);
    if (code < 0x2800 || code > 0x28ff) chars += 1;
  }
  return chars;
};

const treeOf = (renderer: TestRenderer): string => {
  let chars = 0;
  for (const word of renderer.getAllText()) chars += unbraille(word);
  return String(chars);
};

async function settle(renderer: TestRenderer): Promise<boolean> {
  let last = treeOf(renderer);
  let stable = 0;
  renderer.flush();
  for (let frame = 0; frame < SETTLE_CEILING; frame++) {
    await turn();
    renderer.advanceTime(FRAME_MS);
    const now = treeOf(renderer);
    const moved = now !== last;
    if (moved || frame % SETTLE_FLUSH_EVERY === 0) renderer.flush();

    // The painted-text walk only decides anything on a frame that stood still,
    // so it is taken on those frames and skipped on the ones that moved.
    if (!moved) {
      const lit = renderer.getPaintedText().length > 0;
      stable = lit ? stable + 1 : 0;
      if (stable >= SETTLE_STABLE_FRAMES && frame + 1 >= SETTLE_MIN_FRAMES) {
        renderer.flush();
        return true;
      }
      if (!lit && frame >= SETTLE_MIN_FRAMES + 2) {
        renderer.flush();
        return false;
      }
    } else {
      stable = 0;
    }
    last = now;
  }
  return renderer.getPaintedText().length > 0;
}

export interface Ink {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;

  element: TestElement;
}

export interface Screen {
  renderer: TestRenderer;
  app: App;

  words(): string[];

  painted(): string[];

  all(): string;

  says(needle: string): boolean;

  countOf(exact: string): number;

  mentions(needle: string): number;

  paintedMentions(needle: string): number;

  joined(): string;

  codeMentions(needle: string): number;

  inkOf(needle: string): Ink[];

  ink(needle: string): Ink;

  leftEdges(): number[];

  every(type: string): TestElement[];

  boundsOf(element: TestElement): ElementBounds | null;

  byText(needle: string): Locator;

  byId(testId: string): Locator;

  update(node: ReactNode): Promise<void>;

  frame(): Promise<void>;

  press(keystrokes: string): Promise<void>;

  pressInto(needle: string, keystrokes: string): Promise<void>;

  clickAt(x: number, y: number): Promise<void>;

  clickOn(needle: string): Promise<void>;

  moveTo(x: number, y: number): Promise<void>;

  highlights(): ReturnType<TestRenderer["getPaintedHighlights"]>;

  selection(): string | null;

  shot(path: string): Promise<string>;

  unmount(): void;
}

// The walk all three ink readers share: the element itself, then its
// ancestors, until one of them answers the reading.
function walkInk<V>(
  screen: Screen,
  entry: Ink,
  read: (element: TestElement) => V | undefined,
): V | undefined {
  let id: number | null = entry.element.id;
  for (let steps = 0; id !== null && steps < 12; steps += 1) {
    const element = screen.renderer.getElement(id);
    if (element === undefined) break;
    const found = read(element);
    if (found !== undefined) return found;
    id = element.parentId;
  }
  return undefined;
}

export const inkColorOf = (screen: Screen, entry: Ink): string =>
  walkInk(screen, entry, (element) => {
    const color = element.style.color;
    return typeof color === "string" && color !== "" ? color : undefined;
  }) ?? "";

export const inkSizeOf = (screen: Screen, entry: Ink): number =>
  walkInk(screen, entry, (element) => {
    const size = element.style.fontSize;
    return typeof size === "number" && size > 0 ? size : undefined;
  }) ?? 0;

export const plateOf = (screen: Screen, entry: Ink): TestElement | null =>
  walkInk(screen, entry, (element) => {
    const fill = element.style.backgroundColor;
    return typeof fill === "string" && fill !== "" ? element : undefined;
  }) ?? null;

function Themed(props: { children: ReactNode }): ReactNode {
  return <MuProvider theme={useAdwaitaMuTheme()}>{props.children}</MuProvider>;
}

const themed = (node: ReactNode, options: StageOptions): ReactNode => (
  <AdwaitaProvider
    scheme={options.scheme ?? DEFAULT_SCHEME}
    accent={options.accent ?? null}
  >
    <TooltipProvider delayDuration={400}>
      <Themed>{node}</Themed>
    </TooltipProvider>
  </AdwaitaProvider>
);

const live: Screen[] = [];

export function releaseAll(): void {
  while (live.length > 0) {
    const screen = live.pop()!;
    try {
      screen.unmount();
    } catch {}
  }
}

function Scene(props: { children: ReactNode }): ReactNode {
  return props.children;
}

interface StageRoot {
  key: string;
  screen: Screen;
  close: () => void;
}

let root: StageRoot | null = null;

const rootKey = (options: StageOptions): string =>
  [
    String(options.width ?? DEFAULT_WIDTH),
    String(options.height ?? DEFAULT_HEIGHT),
    options.scheme ?? "default",
    options.accent ?? "scheme",
    options.windowKeys === undefined ? "plain" : "window-keys",
  ].join("|");

export async function stage(
  node: ReactNode,
  options: StageOptions = {},
): Promise<Screen> {
  const key = rootKey(options);
  if (root !== null && root.key === key) {
    await root.screen.update(node);
    return root.screen;
  }
  if (root !== null) root.close();

  const { width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT } = options;
  const { renderer, render, unmount } = createTestRoot({
    width,
    height,
    ...(options.windowKeys === undefined
      ? {}
      : { onKeyDown: options.windowKeys }),
  });
  let scenes = 0;
  const paint = (next: ReactNode): void => {
    scenes += 1;
    render(
      themed(<Scene key={`scene-${String(scenes)}`}>{next}</Scene>, options),
    );
  };
  paint(node);

  // Every read below hands back what the last settled frame holds. `findByType`
  // dumps and re-parses the whole native tree on each call, and a test makes
  // dozens of those calls, so the walk is taken once per frame and the answers
  // are read from it. Any call that paints again opens a new generation.
  let generation = 0;
  const settled = async (): Promise<void> => {
    await settle(renderer);
    generation += 1;
  };

  let readFor = -1;
  let textsCache: { element: TestElement; text: string }[] | null = null;
  let wordsCache: string[] | null = null;
  let paintedCache: string[] | null = null;
  const everyCache = new Map<string, TestElement[]>();

  const reopen = (): void => {
    if (readFor === generation) return;
    readFor = generation;
    textsCache = null;
    wordsCache = null;
    paintedCache = null;
    everyCache.clear();
  };

  const texts = (): { element: TestElement; text: string }[] => {
    reopen();
    if (textsCache === null)
      textsCache = renderer
        .findByType("text")
        .map((element) => ({ element, text: element.text ?? "" }))
        .filter((entry) => entry.text !== "");
    return textsCache;
  };

  const words = (): string[] => {
    reopen();
    if (wordsCache === null) wordsCache = renderer.getAllText();
    return wordsCache;
  };

  const paintedWords = (): string[] => {
    reopen();
    if (paintedCache === null) paintedCache = renderer.getPaintedText();
    return paintedCache;
  };

  const everyOfType = (type: string): TestElement[] => {
    reopen();
    const kept = everyCache.get(type);
    if (kept !== undefined) return kept;
    const found = renderer.findByType(type);
    everyCache.set(type, found);
    return found;
  };

  await settled();
  const app = await connectTest(renderer);

  const screen: Screen = {
    renderer,
    app,
    words,
    painted: paintedWords,
    all: () => [...new Set([...words(), ...paintedWords()])].join("\n"),
    says: (needle) =>
      words().some((word) => word.includes(needle)) ||
      paintedWords().some((word) => word.includes(needle)),
    countOf: (exact) => texts().filter((entry) => entry.text === exact).length,
    mentions: (needle) =>
      words().filter((word) => word.includes(needle)).length,
    paintedMentions: (needle) =>
      paintedWords().filter((word) => word.includes(needle)).length,
    joined: () => paintedWords().join(""),
    codeMentions: (needle) => paintedWords().join("").split(needle).length - 1,
    inkOf: (needle) =>
      texts()
        .filter((entry) => entry.text.includes(needle))
        .map((entry) => {
          const bounds = renderer.getElementBounds(entry.element.id);
          return {
            text: entry.text,
            x: bounds?.x ?? Number.NaN,
            y: bounds?.y ?? Number.NaN,
            width: bounds?.width ?? Number.NaN,
            height: bounds?.height ?? Number.NaN,
            element: entry.element,
          };
        }),
    ink: (needle) => {
      const found = screen.inkOf(needle);
      if (found.length === 0)
        throw new Error(
          `nothing on screen says "${needle}" — the screen says: ${screen
            .words()
            .slice(0, 24)
            .join(" | ")}`,
        );
      if (found.length > 1)
        throw new Error(
          `"${needle}" is printed ${found.length} times — narrow the claim`,
        );
      return found[0]!;
    },
    every: everyOfType,
    boundsOf: (element) => renderer.getElementBounds(element.id),
    leftEdges: () =>
      [
        ...new Set(
          texts().map(
            (entry) => renderer.getElementBounds(entry.element.id)?.x ?? -1,
          ),
        ),
      ].sort((a, b) => a - b),
    byText: (needle) => app.getByText(needle),
    byId: (testId) => app.getByTestId(testId),
    update: async (next) => {
      paint(next);
      await settled();
    },
    frame: async () => {
      await settled();
    },
    press: async (keystrokes) => {
      await app.call("keystrokes", { keys: keystrokes });
      await settled();
    },
    pressInto: async (needle, keystrokes) => {
      const found = screen.inkOf(needle)[0];
      if (found === undefined)
        throw new Error(`nothing on screen says "${needle}"`);
      await app.call("keystrokes", {
        keys: keystrokes,
        elementId: found.element.id,
      });
      await settled();
    },
    clickAt: async (x, y) => {
      await app.mouse.click({ x, y });
      await settled();
    },
    clickOn: async (needle) => {
      await screen.byText(needle).click();
      await settled();
    },
    moveTo: async (x, y) => {
      await app.mouse.move({ x, y });
      await settled();
    },
    highlights: () => renderer.getPaintedHighlights(),
    selection: () => renderer.getSelectedText(),
    shot: async (path) => app.screenshot({ path }),
    unmount: () => {
      const at = live.indexOf(screen);
      if (at >= 0) live.splice(at, 1);
      if (root !== null && root.screen === screen) root = null;
      void app.close();
      unmount();
    },
  };

  root = { key, screen, close: () => screen.unmount() };
  return screen;
}
