import { describe, expect, test } from "bun:test";
import { gridColumnsOf, gridRowsOf } from "./grid";

const HEAD = ["USER", "PID", "%CPU", "SIZE", "COMMAND"];

const ROWS = [
  ["root", "1", "0.0", "21K", "/run/current-system/systemd"],
  ["dana", "1184489", "21.5", "1.6 GB", "/nix/store/firefox"],
  ["dana", "396463", "0.0", "3.1 KB", "bash"],
];

describe("the columns of a grid a lens read", () => {
  test("a column whose cells are all numbers is a column of figures", () => {
    const columns = gridColumnsOf(HEAD, ROWS);

    expect(columns.map((column) => column.figure)).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
  });

  test("a column of sizes is a column of figures, since a size is a figure", () => {
    const [size] = gridColumnsOf(["SIZE"], [["21K"], ["1.6 GB"], ["0 B"]]);
    expect(size?.figure).toBe(true);
  });

  test("one word in the column makes the whole column a column of words", () => {
    const [pid] = gridColumnsOf(["PID"], [["1"], ["2"], ["?"]]);
    expect(pid?.figure).toBe(false);
  });

  test("a column of times, versions and dates lines up on its first letter", () => {
    const columns = gridColumnsOf(
      ["START", "VERSION", "WHEN"],
      [
        ["nov09", "1.2.3", "2026-11-19"],
        ["21:53", "v4.1.11", "yesterday"],
      ],
    );
    expect(columns.map((column) => column.figure)).toEqual([
      false,
      false,
      false,
    ]);
  });

  test("the header never makes a column a figure, and an empty column is not one", () => {
    expect(gridColumnsOf(["42"], [[""], [""]])[0]?.figure).toBe(false);
    expect(gridColumnsOf(["COUNT"], [[""], ["three"]])[0]?.figure).toBe(false);
  });

  test("a short row's figures are still read from their own column", () => {
    const columns = gridColumnsOf(HEAD, [
      ["dana", "396463", "0.0", "3.1 KB"],
      ["dana", "396463", "0.0", "3.1 KB"],
    ]);
    expect(columns[3]?.figure).toBe(true);
    expect(columns[4]?.figure).toBe(false);
  });
});

describe("the rows of a grid a lens read", () => {
  test("every row is as long as the header, so no cell lands in its neighbour's column", () => {
    const rows = gridRowsOf(HEAD, [
      ["root", "1", "0.0", "21K"],
      ["dana", "396463", "0.0", "3.1 KB", "bash", "and more"],
    ]);

    expect(rows.map((row) => row.length)).toEqual([5, 5]);
    expect(rows[0]?.[4]).toBe("");
    expect(rows[1]?.[4]).toBe("bash");
  });

  test("the header's own words are never a row", () => {
    expect(gridRowsOf(HEAD, ROWS)[0]?.[0]).toBe("root");
  });
});
