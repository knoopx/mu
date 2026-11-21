import { formatSize } from "@earendil-works/pi-coding-agent";
import { headerLineOf } from "../lib/agent/toolPreview";
import type { CallRule } from "../lib/lenses/types";
import { answeredAPicture } from "../lib/lenses/match";

export const pictureRule: CallRule = {
  id: "picture",
  name: "picture",
  tools: ["*"],

  match: answeredAPicture,

  read(call) {
    const picture = call.picture;
    if (picture === undefined) return null;
    return {
      statement: "",
      blocks: [
        {
          kind: "picture",
          src: picture.src,
          mimeType: picture.mimeType,
          bytes: picture.bytes,
          title: call.path === "" ? picture.mimeType : call.path,
        },
      ],
    };
  },

  preview(call) {
    const picture = call.picture;
    if (picture === undefined) return null;
    return headerLineOf(call.path, [
      `${picture.mimeType} \u00b7 ${formatSize(picture.bytes)}`,
    ]);
  },
};
