// The path commands, run as snippets: the paths a command answers, taken apart.
import { describe, expect, test } from "vitest";

import { PATH_COMMANDS } from "./paths";
import { SHAPING_COMMANDS } from "./shaping";
import { answered, refusedWith } from "../test/snippets";

const here = [...PATH_COMMANDS, ...SHAPING_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("a path taken apart", () => {
  test("the last part, and the folder it stands in", async () => {
    expect(await ran("\"/home/viking/spam.txt\" | path basename")).toBe(
      "spam.txt",
    );
    expect(await ran("\"/home/viking/spam.txt\" | path dirname")).toBe(
      "/home/viking",
    );
    expect(await ran("\"src/lib/eval.ts\" | path dirname")).toBe("src/lib");
  });
  test("rows of paths answer rows of answers", async () => {
    expect(await ran("[\"a/x.ts\" \"b/y.ts\"] | path basename")).toEqual([
      "x.ts",
      "y.ts",
    ]);
  });
  test("the parts, and back again", async () => {
    expect(await ran("\"/home/viking/mu\" | path split")).toEqual([
      "/",
      "home",
      "viking",
      "mu",
    ]);
    expect(await ran("[\"/\", \"home\", \"viking\", \"mu\"] | path join")).toBe(
      "/home/viking/mu",
    );
    expect(await ran("[\"src\", \"lib\"] | path join")).toBe("src/lib");
  });
  test("parse answers the three parts a name is made of", async () => {
    expect(await ran("\"/home/viking/spam.txt\" | path parse")).toEqual({
      parent: "/home/viking",
      stem: "spam",
      extension: "txt",
    });
    expect(await ran("\"/etc/conf.d\" | path parse --extension \"\"")).toEqual({
      parent: "/etc",
      stem: "conf.d",
      extension: "",
    });
  });
  test("a hidden name carries no extension", async () => {
    expect(await ran("\"/home/viking/.gitignore\" | path parse | get extension")).toBe(
      "",
    );
  });
  test("the record parse answered joins back into the path it came from", async () => {
    expect(
      await ran("\"/home/viking/spam.txt\" | path parse | path join"),
    ).toBe("/home/viking/spam.txt");
  });
});

describe("a path written from another path", () => {
  test("down into it, and up out of the way", async () => {
    expect(
      await ran("\"/home/viking/mu/src\" | path relative-to \"/home/viking\""),
    ).toBe("mu/src");
    expect(
      await ran(
        "\"/home/viking/mu\" | path relative-to \"/home/viking/plugin\"",
      ),
    ).toBe("../mu");
  });
  test("two paths of different kinds are refused", async () => {
    expect(
      await refused("\"src/a.ts\" | path relative-to \"/home/viking\""),
    ).toContain("two paths of one kind");
  });
  test("a row that is not a path says what it is", async () => {
    expect(await refused("[[path]; [1]] | get path | path basename")).toContain(
      "reads a path",
    );
  });
});
