// The set commands: two tables read as sets of rows.
//
// Nushell keeps these in `crates/nu-command/src/filters/` as `difference.rs`,
// `intersect.rs` and `union.rs`. Three things are common to all of them, and
// they are read off those files rather than guessed:
//
//   - Each takes one required word, the other list, and refuses anything that
//     is not a list there. `extract_other_list` in `filters/utils.rs` says
//     "Expected a list from `other` argument", so `[1 2] | difference 42` is an
//     error and not an empty answer.
//   - Each keys a row by its NUON spelling. `value_to_key` in the same file is
//     `nuon::to_nuon` over the value with its attributes sorted first, so `1`,
//     `"1"` and `true` are three different rows, and `{a: 1, b: 2}` is the same
//     row as `{b: 2, a: 1}`. `keyOf` below is that spelling written here.
//   - Each walks the input in order and keeps a row once. A row already kept is
//     not kept again, so every answer is de-duplicated and in the input's own
//     order - which is what Nushell's tests state, in their names:
//     `difference_dedups_output`, `union_dedups_both`,
//     `intersect_preserves_input_order`.
//
// `union` is the one that reads the other list too: its loop puts the input's
// rows first and then the other list's, skipping any key already seen.
import { NuError, type NuCommand } from "./api";
import { one, stated } from "./define";
import {
  isCellPath,
  isList,
  isRecord,
  listOf,
  rowsOf,
  typeOf,
  type NuValue,
} from "../lib/values";

/**
 * One row's key, spelled the way Nushell's `value_to_key` spells it.
 *
 * A record's columns are sorted before they are written, because
 * `sort_attributes` runs first there, so two records that hold the same cells
 * in a different order are one row and not two.
 */
function keyOf(value: NuValue): string {
  if (value === null) return "null";
  // A string is quoted and a number is not, which is what keeps `1` and `"1"`
  // apart the way NUON keeps them apart.
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (isList(value)) return `[${value.items.map(keyOf).join(", ")}]`;
  // A cell path and a closure are shapes NUON has no spelling for either, so
  // they are named by what they are rather than by their parts - a closure's
  // body is a function, and a function has no JSON spelling at all.
  if (isCellPath(value)) return `$.${value.steps.join(".")}`;
  if (typeof value === "object" && "call" in value) return "<closure>";
  if (isRecord(value)) {
    const cells = [...value.entries]
      .map(([key, cell]) => [key, cell] as [string, NuValue])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${cells.map(([key, cell]) => `${JSON.stringify(key)}: ${keyOf(cell)}`).join(", ")}}`;
  }
  return JSON.stringify(value) ?? "";
}

/** The other list, or a refusal that names the type standing where it was read. */
function otherOf(call: Parameters<NuCommand["run"]>[0]): NuValue[] {
  const other = call.positional[0];
  if (other === undefined)
    throw new NuError("read the other list at the end of the line", "e.g. `[1 2] | difference [2 3]`");
  if (!isList(other))
    throw new NuError(
      `expected a list, but the other argument is ${typeOf(other)}`,
      "expected a list from `other` argument",
    );
  return other.items;
}

export const SET_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "difference",
    family: "filters",
    summary: "the rows this input holds and the other list does not",
    params: [one("other", "list", true, "the list to read against")],
    run: (call) => {
      const other = new Set(otherOf(call).map(keyOf));
      const seen = new Set<string>();
      const kept: NuValue[] = [];
      for (const row of rowsOf(call.input)) {
        const key = keyOf(row);
        if (other.has(key)) continue;
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(row);
      }
      return listOf(kept);
    },
  }),

  stated({
    name: "intersect",
    family: "filters",
    summary: "the rows both this input and the other list hold",
    params: [one("other", "list", true, "the list to read against")],
    run: (call) => {
      const other = new Set(otherOf(call).map(keyOf));
      const seen = new Set<string>();
      const kept: NuValue[] = [];
      for (const row of rowsOf(call.input)) {
        const key = keyOf(row);
        if (!other.has(key)) continue;
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(row);
      }
      return listOf(kept);
    },
  }),

  stated({
    name: "union",
    family: "filters",
    summary: "the rows of both lists, each one once",
    params: [one("other", "list", true, "the list to read against")],
    run: (call) => {
      // The input's rows come first, then the other list's - so a row the two
      // share is the input's copy, and the order is the input's and then the
      // other list's.
      const seen = new Set<string>();
      const kept: NuValue[] = [];
      for (const row of [...rowsOf(call.input), ...otherOf(call)]) {
        const key = keyOf(row);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(row);
      }
      return listOf(kept);
    },
  }),
];