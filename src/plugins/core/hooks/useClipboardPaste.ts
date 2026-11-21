import { useCallback, useRef, useState } from "react";
import { formatSize } from "@earendil-works/pi-coding-agent";
import {
  attachmentOf,
  type ComposerAttachment,
} from "../components/composer/attachments";
import {
  readClipboardImage,
  readClipboardText,
} from "../lib/composer/clipboard";
import { errMsg } from "../lib/utils/errMsg";

export interface ClipboardEffects {
  attach(attachment: ComposerAttachment): void;
  appendText(text: string): void;
  notify(message: string, type?: "warning"): void;
  system(text: string): void;
}

export function useClipboardPaste(effects: ClipboardEffects): {
  paste(): void;
  pasting: boolean;
} {
  const [pasting, setPasting] = useState(false);
  const runningRef = useRef(false);
  const effectsRef = useRef(effects);
  effectsRef.current = effects;

  const paste = useCallback((): void => {
    if (runningRef.current === true) return;
    runningRef.current = true;
    setPasting(true);
    void (async () => {
      const events = effectsRef.current;
      try {
        const image = await readClipboardImage();
        if (image.value !== null) {
          events.attach(attachmentOf(image.value.data, image.value.mimeType));
          events.notify(
            `Image pasted · ${image.value.mimeType} · ${formatSize(image.value.data.length)}`,
          );
          return;
        }

        const text = await readClipboardText();
        if (text.value !== null) {
          events.appendText(text.value);
          if (text.fromSelection) {
            events.notify("Pasted the selection — the clipboard held nothing");
          }
          return;
        }
        events.notify(
          text.noCommand
            ? "No clipboard tool found — install wl-clipboard or xclip"
            : "Clipboard has nothing to paste",
          "warning",
        );
      } catch (err: unknown) {
        events.system(`Paste failed: ${errMsg(err)}`);
      } finally {
        runningRef.current = false;
        setPasting(false);
      }
    })();
  }, []);

  return { paste, pasting };
}
