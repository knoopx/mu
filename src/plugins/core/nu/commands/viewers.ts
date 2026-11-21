// The viewer commands: a value drawn as words, asked for from inside the snippet.
//
// mu already draws a value's shape under the snippet — `lib/view.ts` turns rows into
// a grid and the band paints it. `table` is that same drawing asked for by a stage,
// which is what a snippet needs when it is building words to hand on: a `save`d
// report, a Markdown block, a string a later stage cuts up. So it answers a string,
// and the grid it answers with is the grid the person sees, from the one renderer.
//
// Nushell's `table` also carries themes, widths and collapse modes, which are all
// about a terminal this app does not have. The one thing it states that survives here
// is the row number: `--index`.
import { MAX_ITEMS } from "../constants";
import { renderValue } from "../lib/render";
import { one, stated } from "./define";
import {
  isList,
  isRecord,
  listOf,
  recordOf,
  type NuValue,
} from "../lib/values";

/** The rows, with their row number in front of each one. */
function numbered(value: NuValue, start: number): NuValue {
  if (!isList(value)) return value;
  return listOf(
    value.items.map((row, index) =>
      isRecord(row)
        ? recordOf([["index", start + index], ...row.entries])
        : recordOf([
            ["index", start + index],
            ["item", row],
          ]),
    ),
  );
}

export const VIEWER_COMMANDS = [
  stated({
    name: "table",
    family: "viewers",
    summary: "the rows as an aligned grid of words",
    params: [
      one("index", "int", false, "number the rows, starting where you say"),
    ],
    run: (call) => {
      const askedFor = call.flag("index");
      if (askedFor === undefined || askedFor === false)
        return renderValue(call.input, MAX_ITEMS);
      const start = typeof askedFor === "number" ? askedFor : 0;
      return renderValue(numbered(call.input, start), MAX_ITEMS);
    },
  }),
];
