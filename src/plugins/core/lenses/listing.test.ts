import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../lib/lenses/command";
import { listingLens } from "./listing";
import type { LensInput } from "../lib/lenses/types";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const LS = [
  "total 4",
  "drwxr-xr-x 1 knoopx users  26 sep 13 03:54 .",
  "drwxr-xr-x 1 knoopx users 258 sep 13 03:54 ..",
  "-rw-r--r-- 1 knoopx users 122 sep 13 03:54 subtasks.json",
  "lrwxrwxrwx 1 knoopx users   9 sep 13 03:54 latest -> build",
].join("\n");

const DU = [
  "4,0K\t/home/knoopx/.cache/huggingface/hub/models--Qwen--Qwen3.8-27B",
  "1,2G\t/home/knoopx/.cache/huggingface/hub/models--ukisai--Swift",
].join("\n");

const listingOf = (command: string, text: string) => {
  const read = listingLens.read(input(command, text));
  const block = read?.blocks[0];
  if (block?.kind !== "tree") throw new Error("expected a folder listing");
  return { read, block };
};

describe("a listing", () => {
  test("the long form of ls answers as a folder: name, mark, size, date", () => {
    const { block } = listingOf("ls -la state/", LS);

    expect(block.entries).toHaveLength(4);
    expect(block.entries[2]?.name).toBe("subtasks.json");
    expect(block.entries[2]?.size).toBe("122 B");

    expect(block.entries[2]?.when).toBe("sep 13 03:54");

    expect(block.entries[2]?.type).toBe("file");
    expect(block.entries[0]?.type).toBe("dir");

    expect(block.entries[0]?.size).toBe("");
    expect(block.entries[3]?.size).toBe("");

    expect(block.entries[3]?.name).toBe("latest -> build");
    expect(block.entries[3]?.type).toBe("symlink");
  });

  test("an entry is the file it is, in the folder the listing was asked for", () => {
    const { block } = listingOf("ls -la state/", LS);

    expect(block.entries[2]?.path).toBe("state/subtasks.json");
    expect(block.entries[3]?.path).toBe("state/latest");

    expect(block.entries[0]?.path).toBe("");
    expect(block.entries[1]?.path).toBe("");
  });

  test("the folder itself needs no prefix, and a listing that cannot say where an entry is gets none", () => {
    const { block: here } = listingOf("ls -la .", LS);
    expect(here.entries[2]?.path).toBe("subtasks.json");

    for (const command of ["ls -la state/ out/", "ls -la state/*"]) {
      const { block } = listingOf(command, LS);
      expect(block.entries[2]?.path).toBe("");
    }
  });

  test("a du line carries its own whole path, so no prefix is added to it", () => {
    const { block } = listingOf("du -sh ~/.cache/huggingface", DU);

    expect(block.entries[0]?.path).toBe(
      "/home/knoopx/.cache/huggingface/hub/models--Qwen--Qwen3.8-27B",
    );

    expect(block.entries[0]?.size).toBe("4 KB");
    expect(block.entries[0]?.when).toBe("");

    expect(block.entries[0]?.type).toBe("");
  });

  test("a mode character the lister's table does not hold names no type", () => {
    const sockets = [
      "total 4",
      "Srw-rw-rw- 1 knoopx users    0 nov 16 09:00 sock",
    ].join("\n");
    const { block } = listingOf("ls -la out/", sockets);

    expect(block.entries[0]?.name).toBe("sock");
    expect(block.entries[0]?.type).toBe("");
  });

  test("the mode states the permissions the row paints, and nothing else", () => {
    const MODES = [
      "total 8",
      "-rwxr-xr-x 1 knoopx users  4096 nov 16 09:00 mu",
      "-rw------- 1 knoopx users    64 nov 16 09:00 secret.env",
      "---------- 1 knoopx users    12 nov 16 09:00 gone",
      "drwxr-x--x 1 knoopx users    34 nov  7 19:36 vault",
      "lrwxrwxrwx 1 knoopx users    12 nov 16 09:00 latest -> mu",
    ].join("\n");
    const { block } = listingOf("ls -la out/", MODES);
    const at = (name: string) =>
      block.entries.find((entry) => entry.name === name)!;

    expect(at("mu").executable).toBe(true);
    expect(at("secret.env").executable).toBe(false);

    expect(at("vault").executable).toBe(false);

    expect(at("latest -> mu").executable).toBe(false);

    expect(at("secret.env").unreadable).toBe(false);
    expect(at("gone").unreadable).toBe(true);

    expect(at("vault").size).toBe("");
    expect(at("gone").size).toBe("12 B");
  });

  test("the caption answers the question the command was asked", () => {
    const { read } = listingOf("ls -la", LS);

    expect(read?.caption).toBe("4 entries · 2 dirs · 122 B");

    expect(read?.consumed).toBe(5);
  });

  test("du's sizes sum in the caption, decimal comma and all", () => {
    const { read } = listingOf("du -sh ~/.cache", DU);
    expect(read?.caption).toContain("2 entries");
    expect(read?.caption).toContain("1.2 GB");
  });

  test("a listing is read where the command named a lister, and only likely elsewhere", () => {
    const named = listingLens.match(input("ls -la state/", LS));
    const bare = listingLens.match(input("cat listing.txt", LS));
    expect(named).toBeGreaterThan(0.85);
    expect(bare).toBeLessThan(0.8);
  });

  test("a plain name list is not a listing", () => {
    expect(
      listingLens.match(input("ls -1", "app.tsx\nlib\npackage.json")),
    ).toBe(0);
  });
});
