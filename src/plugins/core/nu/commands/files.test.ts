// The file commands, twice over: against a gate a test hands in, and against the
// gate the plugin really registers.
//
// The first half is where the commands' decisions live — which shape a name asks
// for, when a file is not replaced, which rows a folder answers. The second half is
// the machine's own answers, on the in-memory disk every test of this app runs on.
import { describe, expect, test } from "vitest";

import { fileCommands, formatOf, type FileGate } from "./files";
import { MATH_COMMANDS } from "./math";
import { FORMAT_COMMANDS } from "./formats";
import { SHAPING_COMMANDS } from "./shaping";
import { STRING_COMMANDS } from "./strings";
import { FAKE_TMP, fakeDisk } from "../../../../../test/disk";
import { fileGate } from "../tools/fileGateway";
import { MAX_LIST_ROWS, MAX_OPEN_BYTES } from "../constants";
import { answered, ranWith, refusedWith } from "../test/snippets";

/** A machine that holds exactly these names. */
const gateOf = (
  files: Record<string, string>,
  folders: Record<string, { name: string; type: string; bytes: number }[]> = {},
): FileGate => ({
  read: async (path) => {
    const text = files[path];
    if (text === undefined)
      return {
        path,
        text: "",
        bytes: 0,
        error: `that file is not there: ${path}`,
      };
    return { path, text, bytes: text.length, error: "" };
  },
  write: async (path, text) => ({ path, bytes: text.length, error: "" }),
  listing: (path) => {
    const entries = folders[path] ?? [];
    return {
      path,
      entries: entries.map((entry) => ({
        ...entry,
        modified: "2026-11-21T10:00:00.000Z",
      })),
      error: folders[path] === undefined ? `${path} is not a folder` : "",
    };
  },
  holds: (path) => files[path] !== undefined || folders[path] !== undefined,
});

// A file command is only ever half a pipeline: the other half shapes what the file
// answered, so the rest of the environment stands beside it here.
const withGate = (gate: FileGate) => [
  ...fileCommands(gate, MAX_OPEN_BYTES, MAX_LIST_ROWS),
  ...SHAPING_COMMANDS,
  ...STRING_COMMANDS,
  ...MATH_COMMANDS,
  ...FORMAT_COMMANDS,
];

const ranAgainst = (snippet: string, gate: FileGate): Promise<unknown> =>
  answered(snippet, withGate(gate));

const refusedAgainst = (snippet: string, gate: FileGate): Promise<string> =>
  refusedWith(snippet, withGate(gate));

describe("a file's name says its shape", () => {
  test("the extension decides what a read becomes", () => {
    expect(formatOf("notes/todo.md")).toBe("");
    expect(formatOf("rows.csv")).toBe("csv");
    expect(formatOf("ROWS.TSV")).toBe("tsv");
    expect(formatOf("state.json")).toBe("json");
    expect(formatOf("events.jsonl")).toBe("ndjson");
  });

  test("a read says which file it read, so a page of words can be named", async () => {
    const gate = gateOf({ "widget.rs": "fn main() {}\n" });
    const opened: string[] = [];
    await ranWith(
      "open widget.rs",
      withGate(gate),
      (path) => opened.push(path),
    );
    expect(opened).toEqual(["widget.rs"]);
  });

  test("a json file opens as a value, and --raw keeps it text", async () => {
    const gate = gateOf({ "state.json": '{"a": 1}' });
    expect(await ranAgainst("open state.json", gate)).toEqual({ a: 1 });
    expect(await ranAgainst("open state.json --raw", gate)).toBe('{"a": 1}');
    expect(await ranAgainst("open -r state.json", gate)).toBe('{"a": 1}');
  });

  test("a csv file opens as rows, and the rows are shaped on", async () => {
    const gate = gateOf({ "rows.csv": "name,size\napp.tsx,12\n" });
    expect(await ranAgainst("open rows.csv | get size | math sum", gate)).toBe(
      12,
    );
  });

  test("a jsonl file opens as one value per line", async () => {
    const gate = gateOf({ "events.jsonl": '{"n": 1}\n{"n": 2}\n' });
    expect(await ranAgainst("open events.jsonl | get n", gate)).toEqual([1, 2]);
  });

  test("text with no shape of its own opens as text, and cuts into lines", async () => {
    const gate = gateOf({ "notes.md": "# one\ntwo\n" });
    expect(await ranAgainst("open notes.md | lines | first", gate)).toBe(
      "# one",
    );
  });

  test("a file whose words do not match its name is refused, and --raw is the way out", async () => {
    const gate = gateOf({ "state.json": "not json at all" });
    expect(await refusedAgainst("open state.json", gate)).toContain(
      "does not read as json text",
    );
    expect(await refusedAgainst("open state.json", gate)).toContain("--raw");
  });

  test("a file that is not there is refused by the name asked for", async () => {
    expect(await refusedAgainst("open nope.json", gateOf({}))).toContain(
      "that file is not there",
    );
  });
});

describe("a file written", () => {
  test("the value is written in the shape the name says", async () => {
    const written: Record<string, string> = {};
    const gate: FileGate = {
      ...gateOf({}),
      write: async (path, text) => {
        written[path] = text;
        return { path, bytes: text.length, error: "" };
      },
    };
    expect(await ranAgainst("[[a, b]; [1, 2]] | save rows.csv", gate)).toEqual({
      path: "rows.csv",
      bytes: 7,
      appended: false,
    });
    expect(written["rows.csv"]).toBe("a,b\n1,2");

    await ranAgainst("{a: 1} | save state.json", gate);
    expect(written["state.json"]).toContain('"a": 1');

    await ranAgainst("[a b] | save notes.txt", gate);
    expect(written["notes.txt"]).toBe("a\nb");

    // `--raw` is the escape hatch: the words as they stand, whatever the name says.
    await ranAgainst('"plain" | save other.json --raw', gate);
    expect(written["other.json"]).toBe("plain");
  });

  test("--raw refuses a value that is not text", async () => {
    expect(
      await refusedAgainst("{a: 1} | save out.txt --raw", gateOf({})),
    ).toContain("save --raw writes text");
  });

  test("a file that is already there is not replaced without --force", async () => {
    const gate = gateOf({ "state.json": "{}" });
    expect(await refusedAgainst("{a: 1} | save state.json", gate)).toContain(
      "is already there",
    );
    expect(await ranAgainst("{a: 1} | save state.json --force", gate)).toEqual({
      path: "state.json",
      bytes: 12,
      appended: false,
    });
    expect(await ranAgainst("{a: 1} | save state.json -f", gate)).toMatchObject(
      {
        appended: false,
      },
    );
  });

  test("--append writes after what is there, and says so", async () => {
    const gate = gateOf({ "log.txt": "one\n" });
    expect(
      await ranAgainst('"two\\n" | save log.txt --append', gate),
    ).toMatchObject({ path: "log.txt", appended: true });
  });

  test("a save that the machine refuses carries the machine's reason", async () => {
    const gate: FileGate = {
      ...gateOf({}),
      write: async () => ({ path: "", bytes: 0, error: "the disk is full" }),
    };
    expect(await refusedAgainst('"x" | save out.txt', gate)).toContain(
      "the disk is full",
    );
  });
});

describe("a folder, and a name", () => {
  test("ls answers a folder's rows, by name", async () => {
    const gate = gateOf(
      {},
      {
        "/work": [
          { name: "zeta.txt", type: "file", bytes: 4 },
          { name: ".hidden", type: "file", bytes: 1 },
          { name: "docs", type: "folder", bytes: 0 },
        ],
      },
    );
    // The name that starts with a dot stays out until it is asked for.
    expect(await ranAgainst('ls "/work" | get name', gate)).toEqual([
      "docs",
      "zeta.txt",
    ]);
    expect(await ranAgainst('ls "/work" --all | get name', gate)).toEqual([
      ".hidden",
      "docs",
      "zeta.txt",
    ]);
  });

  test("ls of what is not a folder is refused, and points at open", async () => {
    const gate = gateOf({ "state.json": "{}" });
    expect(await refusedAgainst("ls state.json", gate)).toContain(
      "not a folder",
    );
  });

  test("path exists reads the words it is given", async () => {
    const gate = gateOf({ "state.json": "{}" });
    expect(await ranAgainst("path exists state.json", gate)).toBe(true);
    expect(await ranAgainst("path exists nope.json", gate)).toBe(false);
    expect(
      await ranAgainst('["state.json" "nope"] | path exists', gate),
    ).toEqual([true, false]);
  });
});

describe("the gate the plugin registers", () => {
  const under = (name: string) => `${FAKE_TMP}/nu-files-${name}`;

  test("writes the folders on the way, and reads the words back", async () => {
    const made = await fileGate.write(
      `${under("deep")}/inner/notes.md`,
      "# one\n",
      false,
    );
    expect(made.error).toBe("");
    expect(made.bytes).toBe(6);

    const read = await fileGate.read(
      `${under("deep")}/inner/notes.md`,
      MAX_OPEN_BYTES,
    );
    expect(read.text).toBe("# one\n");
    expect(read.error).toBe("");

    const after = await fileGate.write(
      `${under("deep")}/inner/notes.md`,
      "two\n",
      true,
    );
    expect(after.bytes).toBe(10);
  });

  test("a folder is refused as a folder, in words that say so", async () => {
    fakeDisk.holdFolder(under("adir"));
    const read = await fileGate.read(under("adir"), MAX_OPEN_BYTES);
    expect(read.error).toContain("directory");
  });

  test("listing answers names, kinds and sizes", async () => {
    const folder = under("list");
    fakeDisk.holdFolder(folder);
    fakeDisk.hold(`${folder}/b.txt`, "1234");
    fakeDisk.hold(`${folder}/a.md`, "#");
    const listed = fileGate.listing(folder, MAX_LIST_ROWS);
    expect(listed.error).toBe("");
    expect(listed.entries.map((entry) => [entry.name, entry.type])).toEqual([
      ["a.md", "file"],
      ["b.txt", "file"],
    ]);
    expect(listed.entries[1]?.bytes).toBe(4);
  });

  test("a name the machine does not hold is not there, and is refused by name", async () => {
    expect(fileGate.holds(under("nothing"))).toBe(false);
    expect(fileGate.holds("")).toBe(false);
    const read = await fileGate.read(under("nothing"), MAX_OPEN_BYTES);
    expect(read.error).toContain("not there");
  });

  test("a file past the bound is refused with its size, not read", async () => {
    const folder = under("big");
    fakeDisk.holdFolder(folder);
    fakeDisk.hold(`${folder}/big.json`, "x".repeat(500));
    const read = await fileGate.read(`${folder}/big.json`, 200);
    expect(read.text).toBe("");
    expect(read.error).toContain("past the");
  });
});
