import { expect, test } from "bun:test";
import { sessionRows, sessionStatusText } from "./sessionRows";
import { SESSION_ROWS_CAP, type SessionListRow } from "./sessionList";

const option = (row: ReturnType<typeof sessionRows>[number]) => {
  expect(row.kind).toBe("option");
  return row.kind === "option" ? row : expect.unreachable();
};

const row = (over: Partial<SessionListRow> = {}): SessionListRow => ({
  path: "/tmp/session.jsonl",
  label: "photo strip",
  age: "now",
  messages: 73,
  duration: "15m",
  ...over,
});

test("a row trails its turns, its span and its age, each under its own mark", () => {
  const only = sessionRows([row()], "");
  expect(only).toHaveLength(1);
  expect(option(only[0]!).figures).toEqual([
    { icon: "rotateLeft", text: "73" },
    { icon: "schedule", text: "15m" },
    { icon: "history", text: "now" },
  ]);
});

test("the turn figure is the session's own count, not the row's position", () => {
  const rows = sessionRows(
    [row({ messages: 7 }), row({ path: "/tmp/b.jsonl", messages: 460 })],
    "",
  );
  expect(rows.map((r) => option(r).figures?.[0]?.text)).toEqual(["7", "460"]);
});

test("the query keeps a session by its name or its age", () => {
  const rows = [
    row({ label: "photo strip", age: "2h" }),
    row({ path: "/tmp/b.jsonl", label: "panel maths", age: "4d" }),
  ];
  expect(sessionRows(rows, "panel").map((r) => r.key)).toEqual([
    "/tmp/b.jsonl",
  ]);
  expect(sessionRows(rows, "4d").map((r) => r.key)).toEqual(["/tmp/b.jsonl"]);
  expect(sessionRows(rows, "")).toHaveLength(2);
});

test("the status line counts what the query left, through the list's own cap", () => {
  expect(sessionStatusText(9, "crop", 4)).toBe("4 of 9 sessions");
  expect(sessionStatusText(9, "", 9)).toBe("9 sessions in this folder");

  const total = SESSION_ROWS_CAP + 40;
  expect(sessionStatusText(total, "", SESSION_ROWS_CAP)).toBe(
    `${total} sessions · newest first`,
  );
});
