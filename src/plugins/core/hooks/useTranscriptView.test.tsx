import { beforeEach, describe, expect, test, vi } from "vitest";
import type { JSX, ReactNode } from "react";
import { createTestRoot } from "@gpuix/react/testing";
import type { PublicInstance } from "@gpuix/react";
import { useTranscriptView } from "./useTranscriptView";
import { draftMode } from "../lib/composer/mode";
import type { TranscriptItem } from "../lib/agent/transcriptState";

interface Box {
  y: number;
  height: number;
}

const PAGE_ID = "page";
const TAIL_ID = "tail";

// Where the renderer says the page stands and where the probe standing after the
// log's last row stands. A box of null is the renderer's answer for a row it is
// not painting, which is how a log scrolled anywhere above its end reads.
const standing = {
  /** How many times the page asked the renderer where its boxes stand. */
  asked: 0,
  page: { y: 0, height: 400 } as Box | null,
  tail: { y: 380, height: 20 } as Box | null,
};

// One renderer for the file, held by reference. The page asks the same one every
// paint, and a renderer rebuilt per paint would ask for the figures again
// whatever the log did, which is the very thing these tests read.
const renderer = {
  getElementBounds: (id: string): Box | null => {
    standing.asked += 1;
    return id === PAGE_ID ? standing.page : standing.tail;
  },
  scrollToItem: (): void => {},
  getListScrollTop: (): [number, number, number] => [0, 0, 0],
};

// The only thing the log asks the renderer for is the figure. Nothing else in
// the graph reaches into @gpuix/react at runtime, so the stub stands on its own.
vi.mock("@gpuix/react", () => ({
  useGpuixRequired: (): unknown => renderer,
}));

// The page the log scrolls in and the probe after its last row. Held for the
// whole file on the same grounds: the figure is asked for on the boxes these
// stand on, and a box rebuilt per paint would ask again whatever the log did.
const listRef = { current: { id: "log" } as unknown as PublicInstance };
const pageRef = { current: { id: PAGE_ID } as unknown as PublicInstance };
const tailRef = { current: { id: TAIL_ID } as unknown as PublicInstance };
const mode = draftMode();

interface Sight {
  followsEnd: boolean;
}
let sights: Sight[] = [];

function LogProbe(props: { items: readonly TranscriptItem[] }): JSX.Element {
  const view = useTranscriptView({
    items: props.items,
    preview: null,
    mode,
    askOpen: false,
    listRef,
    pageRef,
    tailRef,
    endAsked: 0,
  });
  sights.push({ followsEnd: view.followsEnd });
  return <div />;
}

// One asking reads both boxes, the page's and the probe's.
const asked = (): number => standing.asked / 2;

const row = (text: string): TranscriptItem => ({
  kind: "user",
  id: `u-${text}`,
  text,
  ts: 1_700_000_000_000,
});

const answering = (text: string): TranscriptItem => ({
  kind: "assistant",
  id: "a1",
  text,
  streaming: true,
  startTs: 1_700_000_000_001,
});

interface Probe {
  show(node: ReactNode): void;
  close(): void;
}

const probe = (): Probe => {
  sights = [];
  const { render, unmount } = createTestRoot();
  return { show: (node) => render(node), close: () => unmount() };
};

const log = (...items: TranscriptItem[]): ReactNode => <LogProbe items={items} />;

beforeEach(() => {
  standing.asked = 0;
  standing.page = { y: 0, height: 400 };
  standing.tail = { y: 380, height: 20 };
  sights = [];
});

describe("the log's end figure", () => {
  test("a piece of an answer arriving does not ask for the figure again", () => {
    const stage = probe();
    stage.show(log(row("one"), answering("Hel")));
    const atRest = asked();

    // The answer grew by a piece: the log hands over a new array and a new row
    // for the row that is answering, and no row arrived or left. The log has not
    // moved, so the probe stands where it stood and the reading would say the
    // same. Asking for it here reads the probe while the list is still laying the
    // log out under it, and the figure it gives hides the affordance for standing
    // at the end again — a box of its own, which moves the boxes the next reading
    // is taken off.
    stage.show(log(row("one"), answering("Hello")));

    expect(atRest).toBeGreaterThan(0);
    expect(asked()).toBe(atRest);
    stage.close();
  });

  test("a row arriving asks for the figure again", () => {
    const stage = probe();
    stage.show(log(row("one"), answering("Hello")));
    const atRest = asked();

    // A row arrived, so the log is a row longer and the probe stands somewhere
    // else. This is what the reading above is withheld for: without it the figure
    // would never be asked again and the log would stand wherever it last stood.
    stage.show(log(row("one"), answering("Hello"), row("two")));

    expect(asked()).toBeGreaterThan(atRest);
    stage.close();
  });

  test("a log standing above its end answers no, and stands at its end again", () => {
    const stage = probe();
    // The probe hangs below the page's bottom edge, so the page is showing rows
    // above the log's end.
    standing.tail = { y: 900, height: 20 };
    stage.show(log(row("one"), answering("Hello")));
    stage.show(log(row("one"), answering("Hello")));
    expect(sights.at(-1)!.followsEnd).toBe(false);

    // The log stands at its end again. A row arriving asks for the reading, and
    // the reading now says yes.
    standing.tail = { y: 380, height: 20 };
    stage.show(log(row("one"), answering("Hello"), row("two")));
    stage.show(log(row("one"), answering("Hello"), row("two")));
    expect(sights.at(-1)!.followsEnd).toBe(true);
    stage.close();
  });
});