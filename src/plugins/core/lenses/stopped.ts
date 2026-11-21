import type { CallReading, CallShape } from "../lib/lenses/types";

export const nothingToRead = (): CallReading => ({
  statement: "",
  blocks: [],
});

export const stoppedReadingOf = (call: CallShape): CallReading =>
  call.output.trim() === ""
    ? nothingToRead()
    : { statement: "", blocks: [{ kind: "print", text: call.output }] };
