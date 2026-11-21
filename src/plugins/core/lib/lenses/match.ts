import { editsOf, fileTextOf } from "./call";
import type { CallShape } from "./types";

export type Matcher = (call: CallShape) => number;

export const CERTAIN = 1;

export const allOf =
  (...parts: readonly Matcher[]): Matcher =>
  (call) => {
    let worst = CERTAIN;
    for (const part of parts) {
      const score = part(call);
      if (score <= 0) return 0;
      worst = Math.min(worst, score);
    }
    return worst;
  };

export const anyOf =
  (...parts: readonly Matcher[]): Matcher =>
  (call) =>
    parts.reduce((best, part) => Math.max(best, part(call)), 0);

export const toolNamed =
  (...names: readonly string[]): Matcher =>
  (call) =>
    names.includes(call.tool) ? CERTAIN : 0;

export const namesAFile: Matcher = (call) =>
  call.path.trim() === "" ? 0 : CERTAIN;

export const takesFile: Matcher = (call) =>
  fileTextOf(call) === "" ? 0 : CERTAIN;

export const takesEdits: Matcher = (call) =>
  editsOf(call).length === 0 ? 0 : CERTAIN;

export const answeredAPicture: Matcher = (call) =>
  call.picture === undefined ? 0 : CERTAIN;

export const unless =
  (part: Matcher): Matcher =>
  (call) =>
    part(call) > 0 ? 0 : CERTAIN;
