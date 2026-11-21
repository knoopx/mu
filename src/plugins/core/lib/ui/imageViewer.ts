import { Listeners } from "../utils/observer";
import { type Shortcut } from "adwaita-gpuix/shortcuts";

export interface ViewerPicture {
  src: string;

  title: string;

  detail: string;
}

export interface ViewerView {
  pictures: ViewerPicture[];

  active: number;
}

export type ViewerKey = string;

const CLOSE_KEYS = new Set(["escape"]);
const BACK_KEYS = new Set(["left", "arrowleft"]);
const FORWARD_KEYS = new Set(["right", "arrowright"]);

export class ImageViewerStore {
  private view: ViewerView | null = null;
  private listeners = new Listeners();

  subscribe = this.listeners.subscribe;

  getSnapshot = (): ViewerView | null => this.view;

  get current(): ViewerView | null {
    return this.view;
  }

  isOpen = (): boolean => this.view !== null;

  open(pictures: ViewerPicture | readonly ViewerPicture[], active = 0): void {
    const group = (
      Array.isArray(pictures) ? pictures : [pictures as ViewerPicture]
    ).filter((picture) => picture.src !== "");
    if (group.length === 0) return;
    this.view = {
      pictures: group,
      active: Math.min(Math.max(active, 0), group.length - 1),
    };
    this.notify();
  }

  close(): void {
    if (this.view === null) return;
    this.view = null;
    this.notify();
  }

  step(delta: number): void {
    const view = this.view;
    if (view === null || view.pictures.length < 2) return;
    const n = view.pictures.length;
    this.view = {
      ...view,
      active: (view.active + delta + n) % n,
    };
    this.notify();
  }

  press(key: ViewerKey): boolean {
    return this.answer(key);
  }

  // A picture up front holds the keyboard until it closes.
  holds(): boolean {
    return this.view !== null;
  }

  private answer(key: ViewerKey): boolean {
    const view = this.view;
    if (view === null) return false;
    const k = key.toLowerCase();
    if (CLOSE_KEYS.has(k)) {
      this.close();
      return true;
    }
    if (BACK_KEYS.has(k)) {
      this.step(-1);
      return true;
    }
    if (FORWARD_KEYS.has(k)) {
      this.step(1);
      return true;
    }
    return false;
  }

  private notify(): void {
    this.listeners.notify();
  }
}

export const imageViewer = new ImageViewerStore();

export function viewPicture(picture: ViewerPicture): void {
  imageViewer.open(picture);
}

export function viewPictures(
  pictures: readonly ViewerPicture[],
  at: number,
): void {
  imageViewer.open(pictures, at);
}

export const viewerHoldsKeystroke = (): boolean => imageViewer.holds();

const CLOSE_HINT: Shortcut = { id: "close", kbds: ["escape"], desc: "close" };
const BROWSE_HINTS: Shortcut[] = [
  { id: "previous", kbds: ["left"], desc: "previous" },
  { id: "next", kbds: ["right"], desc: "next" },
];

export function viewerHints(walking: boolean): Shortcut[] {
  return walking ? [...BROWSE_HINTS, CLOSE_HINT] : [CLOSE_HINT];
}
