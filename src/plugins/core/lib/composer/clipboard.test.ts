import { describe, expect, test } from "vitest";
import {
  readClipboardImage,
  readClipboardText,
  type ClipboardRunner,
} from "./clipboard";

interface Missing {
  missing: true;
}

const MISSING: Missing = { missing: true };

const stage = (answers: Record<string, string | Buffer | Missing>) => {
  const calls: string[] = [];
  const run: ClipboardRunner = async (command, args) => {
    const key = [command, ...args].join(" ");
    calls.push(key);
    const answer = answers[key] ?? "";
    if (Buffer.isBuffer(answer)) return { bytes: answer, missing: false };
    if (typeof answer === "string")
      return { bytes: Buffer.from(answer, "utf-8"), missing: false };
    return { bytes: Buffer.alloc(0), missing: true };
  };
  return { run, calls };
};

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("readClipboardText", () => {
  test("reads the text the clipboard offers, with its own newline kept", async () => {
    const { run, calls } = stage({
      "wl-paste --list-types": "text/plain\nUTF8_STRING\n",
      "wl-paste --type text/plain": "hello world\n",
    });
    const answer = await readClipboardText(run);
    expect(answer.value).toBe("hello world\n");
    expect(answer.noCommand).toBe(false);
    expect(answer.fromSelection).toBe(false);
    expect(calls).toContain("wl-paste --type text/plain");
  });

  test("falls to the next spelling when one of them answers nothing", async () => {
    const { run } = stage({
      "wl-paste --list-types":
        "text/plain;charset=utf-8\ntext/plain\nUTF8_STRING\n",
      "wl-paste --type text/plain;charset=utf-8": "",
      "wl-paste --type text/plain": "from the plain spelling",
    });
    expect((await readClipboardText(run)).value).toBe(
      "from the plain spelling",
    );
  });

  test("reads the X clipboard when wl-paste is not installed", async () => {
    const { run } = stage({
      "wl-paste --list-types": MISSING,
      "xclip -selection clipboard -t TARGETS -o":
        "TARGETS: TIMESTAMP UTF8_STRING STRING\n",
      "xclip -selection clipboard -t UTF8_STRING -o": "from xclip",
    });
    expect((await readClipboardText(run)).value).toBe("from xclip");
  });

  test("falls back to the selection only when the clipboard held nothing", async () => {
    const { run, calls } = stage({
      "wl-paste --list-types": "",
      "wl-paste --list-types --primary": "text/plain\n",
      "wl-paste --type text/plain --primary": "what was highlighted",
    });
    const answer = await readClipboardText(run);
    expect(answer.value).toBe("what was highlighted");
    expect(answer.fromSelection).toBe(true);
  });

  test("does not reach past the clipboard into the selection", async () => {
    const { run, calls } = stage({
      "wl-paste --list-types": "text/plain\n",
      "wl-paste --type text/plain": "on the clipboard",
    });
    expect((await readClipboardText(run)).value).toBe("on the clipboard");
    expect(calls.some((key) => key.includes("--primary"))).toBe(false);
  });

  test("keeps the whitespace someone copied on purpose", async () => {
    const { run } = stage({
      "wl-paste --list-types": "text/plain\n",
      "wl-paste --type text/plain": "   ",
    });
    expect((await readClipboardText(run)).value).toBe("   ");
  });

  test("a blank selection is not a highlight that was missed", async () => {
    const { run } = stage({
      "wl-paste --list-types": "",
      "wl-paste --list-types --primary": "text/plain\n",
      "wl-paste --type text/plain --primary": "\n",
    });
    const answer = await readClipboardText(run);
    expect(answer.value).toBeNull();
    expect(answer.noCommand).toBe(false);
  });

  test("says when no clipboard program is installed at all", async () => {
    const { run } = stage({
      "wl-paste --list-types": MISSING,
      "wl-paste --list-types --primary": MISSING,
      "xclip -selection clipboard -t TARGETS -o": MISSING,
      "xclip -selection primary -t TARGETS -o": MISSING,
    });
    const answer = await readClipboardText(run);
    expect(answer.value).toBeNull();
    expect(answer.noCommand).toBe(true);
  });

  test("an empty clipboard is an empty clipboard, not a missing tool", async () => {
    const { run } = stage({});
    const answer = await readClipboardText(run);
    expect(answer.value).toBeNull();
    expect(answer.noCommand).toBe(false);
  });
});

describe("readClipboardImage", () => {
  test("reads the image the clipboard offers, as the type it named", async () => {
    const { run } = stage({
      "wl-paste --list-types": "image/png\nimage/jpeg\n",
      "wl-paste --type image/png --no-newline": png,
    });
    const answer = await readClipboardImage(run);
    expect(answer.value?.mimeType).toBe("image/png");
    expect([...(answer.value?.data ?? [])]).toEqual([...png]);
  });

  test("never pastes an image as text", async () => {
    const { run, calls } = stage({
      "wl-paste --list-types": "image/png\n",
      "wl-paste --type image/png --no-newline": png,
    });
    const answer = await readClipboardText(run);
    expect(answer.value).toBeNull();
    expect(calls).toEqual(["wl-paste --list-types"]);
  });

  test("a text clipboard does not reach into the selection for an image", async () => {
    const { run, calls } = stage({
      "wl-paste --list-types": "text/plain\n",
      "wl-paste --list-types --primary": "image/png\n",
      "wl-paste --type image/png --primary --no-newline": png,
    });
    expect((await readClipboardImage(run)).value).toBeNull();
    expect(calls.some((key) => key.includes("--primary"))).toBe(false);
  });

  test("an image is still found when the clipboard holds both kinds", async () => {
    const { run } = stage({
      "wl-paste --list-types": "text/plain\nimage/png\n",
      "wl-paste --type image/png --no-newline": png,
    });
    expect((await readClipboardImage(run)).value?.mimeType).toBe("image/png");
  });

  test("an offer that names an image but answers nothing is no image", async () => {
    const { run } = stage({
      "wl-paste --list-types": "image/png\n",
      "wl-paste --type image/png --no-newline": "",
    });
    expect((await readClipboardImage(run)).value).toBeNull();
  });
});
