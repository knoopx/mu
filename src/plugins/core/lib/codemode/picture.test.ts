import { describe, expect, test } from "bun:test";

import type { ToolTranscriptItem } from "../agent/transcriptState";
import { codemodePictureOf } from "./picture";

const itemOf = (over: Partial<ToolTranscriptItem>): ToolTranscriptItem => ({
  kind: "tool",
  id: "c-1",
  toolCallId: "c-1",
  name: "codemode",
  args: { code: "image(block);" },
  status: "ok",
  output: "",
  ...over,
});

const IMAGE = {
  src: "data:image/png;base64,iVBORw0KGgo=",
  mimeType: "image/png",
  bytes: 8,
};

const SAVED = "[Image saved to /tmp/pi-codemode/a.jpg (image/png, 8 bytes)]";

describe("codemodePictureOf", () => {
  test("a script that showed no picture has none", () => {
    expect(codemodePictureOf(itemOf({}), "text only")).toBeNull();
  });

  test("the file pi named in the answer titles the picture", () => {
    const picture = codemodePictureOf(
      itemOf({ image: IMAGE }),
      `note\n\n${SAVED}`,
    );
    expect(picture?.title).toBe("/tmp/pi-codemode/a.jpg");
  });

  test("an answer that names no file leaves the kind as the title", () => {
    const picture = codemodePictureOf(itemOf({ image: IMAGE }), "note");
    expect(picture?.title).toBe("image/png");
    expect(picture?.bytes).toBe(8);
  });

  test("bytes the log cannot draw are not a picture", () => {
    const picture = codemodePictureOf(
      itemOf({
        image: { src: "", mimeType: "image/png", bytes: 0 },
      }),
      "",
    );
    expect(picture).toBeNull();
  });
});
