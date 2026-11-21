import type { ToolPaintRow } from "../../../core/lib/ui/toolRowPaint";
import { counted, partsLine } from "../../../core/lib/agent/toolText";
import type { Lens } from "../../../core/lib/lenses/types";
import { MAX_JSON_ROWS } from "../../../core/lib/lenses/budgets";

const JSON_PROGRAMS: readonly string[] = [
  "jq",
  "curl",
  "cat",
  "bat",
  "yq",
  "gron",
];

const NAME_FIELDS: readonly string[] = [
  "name",
  "title",
  "id",
  "key",
  "slug",
  "path",
  "file",
  "version",
  "status",
  "state",
];

type Value =
  | string
  | number
  | boolean
  | null
  | Value[]
  | { [key: string]: Value };

function scalarOf(value: Value): string | null {
  if (value === null) return "null";
  if (typeof value === "string") return value === "" ? '""' : value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  return null;
}

function shapeOf(value: Value): string {
  if (Array.isArray(value)) return counted(value.length, "item");
  const object = objectOf(value);
  if (object !== null) return `{${String(Object.keys(object).length)} keys}`;
  return "";
}

function objectOf(value: Value): { [key: string]: Value } | null {
  if (value === null || Array.isArray(value) || typeof value !== "object")
    return null;
  return value;
}

function nameOf(item: { [key: string]: Value }): string | null {
  for (const field of NAME_FIELDS) {
    const value = scalarOf(item[field] as Value);
    if (value !== null) return value;
  }
  return null;
}

function detailOf(item: { [key: string]: Value }): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(item)) {
    const scalar = scalarOf(value);
    if (scalar !== null) parts.push(`${key}=${scalar}`);
    else parts.push(`${key}=${shapeOf(value)}`);
    if (parts.length >= 3) break;
  }
  return parts.join(" ");
}

function jsonOf(
  lines: readonly string[],
): { value: Value; consumed: number } | null {
  for (let end = lines.length; end > 0; end -= 1) {
    const text = lines.slice(0, end).join("\n").trim();
    if (text === "" || (!text.startsWith("{") && !text.startsWith("[")))
      return null;
    try {
      const value: unknown = JSON.parse(text);
      if (value !== null && typeof value === "object")
        return { value: value as Value, consumed: end };
      return null;
    } catch {
      if (lines.length - end > 8) return null;
    }
  }
  return null;
}

export const jsonLens: Lens = {
  id: "json",
  name: "json",

  rank: 100,

  match(input) {
    const first = input.lines[0]?.trim() ?? "";
    if (!first.startsWith("{") && !first.startsWith("[")) return 0;
    const parsed = jsonOf(input.lines);
    if (parsed === null) return 0;
    const base = 0.65;
    const asked = input.shape.stages.some((stage) =>
      JSON_PROGRAMS.includes(stage.program),
    );
    return Math.min(0.9, base + (asked ? 0.2 : 0));
  },

  read(input) {
    const parsed = jsonOf(input.lines);
    if (parsed === null) return null;

    const rows: ToolPaintRow[] = [];
    let over = 0;

    if (Array.isArray(parsed.value)) {
      const items = parsed.value;
      over = Math.max(0, items.length - MAX_JSON_ROWS);
      items.slice(0, MAX_JSON_ROWS).forEach((item, index) => {
        const scalar = scalarOf(item);
        const object = objectOf(item);
        const named = object === null ? null : nameOf(object);
        rows.push({
          key: `item-${String(index)}`,
          id: Array.isArray(item) ? String(index) : "",
          primary: scalar ?? named ?? shapeOf(item),
          secondary: object === null ? "" : detailOf(object),
          badge: scalar === null && named === null ? shapeOf(item) : "",
        });
      });
      const caption = counted(items.length, "item");
      return {
        caption,
        blocks: rows.length === 0 ? [] : [{ kind: "rows", rows, hidden: over }],
        consumed: parsed.consumed,
      };
    }

    const entries = Object.entries(parsed.value as { [key: string]: Value });
    over = Math.max(0, entries.length - MAX_JSON_ROWS);
    entries.slice(0, MAX_JSON_ROWS).forEach(([key, value]) => {
      const scalar = scalarOf(value);
      rows.push({
        key: `key-${key}`,
        primary: key,
        secondary: scalar ?? "",
        badge: scalar === null ? shapeOf(value) : "",
      });
    });

    return {
      caption: counted(entries.length, "key"),
      blocks: rows.length === 0 ? [] : [{ kind: "rows", rows, hidden: over }],
      consumed: parsed.consumed,
    };
  },
};
