// The string commands: the ones that turn text into rows, and rows into text.
//
// A command's answer arrives as text, and `web-fetch`, `github-file` and a file
// opened by `open` are only useful once the snippet cuts them up. So this is the
// family that answers most: split a page into lines, split a line into columns,
// find the word, join the parts back into one string.
//
// Every one of them takes a string or a list of strings, and refuses a row that is
// neither by what it is, so `lines` on a table says so instead of answering with
// `"[object Object]"`.
import { NuError, type NuCommand, type NuParam } from "./api";
import { asked, on, one, stated } from "./define";
import { textOf } from "../lib/render";
import {
  isList,
  listOf,
  recordOf,
  rowsOf,
  typeOf,
  type NuValue,
} from "../lib/values";

/** The words the command reads: one string, or every string in the rows. */
function textsOf(value: NuValue, name: string): string[] {
  if (typeof value === "string") return [value];
  const rows = rowsOf(value);
  if (rows.length === 1 && rows[0] === null) return [];
  return rows.map((row, index) => {
    if (typeof row !== "string")
      throw new NuError(
        `${name} reads text`,
        `row ${String(index)} is ${typeOf(row)}: take the column you want first, with get`,
      );
    return row;
  });
}

/** One answer for one string, or a list of them for a list of strings. */
const eachText = (
  call: Parameters<NuCommand["run"]>[0],
  name: string,
  answer: (text: string) => NuValue,
): NuValue => {
  const wasList = isList(call.input);
  const texts = textsOf(call.input, name);
  const made = texts.map(answer);
  return wasList ? listOf(made) : (made[0] ?? null);
};

/** The two words a comparison against one needle asks for. */
const findParams = (findWords: string): NuParam[] => [
  one("find", "string", true, findWords),
  on("ignore-case", "read the letters as they come, upper or lower", "i"),
];

/**
 * The shape `str contains`, `str starts-with` and `str ends-with` share: the word
 * asked for is read from the call and held against every text, both sides
 * lowercased when `--ignore-case` stands.
 */
const againstFind = (
  call: Parameters<NuCommand["run"]>[0],
  name: string,
  wanted: string,
  holds: (text: string, find: string) => boolean,
): NuValue => {
  const find = String(call.at(0, wanted));
  const loose = asked(call, "ignore-case", "i");
  return eachText(call, name, (text) =>
    loose ? holds(text.toLowerCase(), find.toLowerCase()) : holds(text, find),
  );
};

/** A needle asked for as text, matched as text or as a pattern. */
function matcher(find: string, regex: boolean): RegExp {
  if (!regex) return new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  try {
    return new RegExp(find);
  } catch (cause: unknown) {
    throw new NuError(
      `that pattern does not read: ${cause instanceof Error ? cause.message : String(cause)}`,
      "str replace --regex takes a regular expression",
    );
  }
}

export const STRING_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "lines",
    family: "strings",
    summary: "text as one row per line",
    run: (call) =>
      listOf(
        textsOf(call.input, "lines")
          .flatMap((text) => text.split(/\r?\n/))
          .filter(
            (line, index, all) => !(line === "" && index === all.length - 1),
          ),
      ),
  }),

  stated({
    name: "split row",
    family: "strings",
    summary: "text as rows, cut at a separator",
    params: [one("separator", "string", true, "the words to cut at")],
    run: (call) => {
      const separator = String(call.at(0, "a separator"));
      if (separator === "")
        throw new NuError('split row cuts at something: split row ","');
      return listOf(
        textsOf(call.input, "split row").flatMap((text) =>
          text.split(separator),
        ),
      );
    },
  }),

  stated({
    name: "split column",
    family: "strings",
    summary: "text as rows of columns, cut at a separator",
    params: [one("separator", "string", true, "the words to cut at")],
    run: (call) => {
      const separator = String(call.at(0, "a separator"));
      if (separator === "")
        throw new NuError('split column cuts at something: split column " "');
      return listOf(
        textsOf(call.input, "split column").map((text) =>
          recordOf(
            text
              .split(separator)
              .map((cell, index) => [`column${index}`, cell]),
          ),
        ),
      );
    },
  }),

  stated({
    name: "str join",
    family: "strings",
    summary: "the rows as one string, with a separator between them",
    params: [one("separator", "string", false, "what to put between the rows")],
    // Joining is the one string command that reads any row, because the rows a
    // snippet joins are usually the numbers a math stage just answered.
    run: (call) =>
      rowsOf(call.input)
        .map(textOf)
        .join(String(call.positional[0] ?? "")),
  }),

  stated({
    name: "str length",
    family: "strings",
    summary: "how many characters",
    run: (call) => eachText(call, "str length", (text) => [...text].length),
  }),

  stated({
    name: "str downcase",
    family: "strings",
    summary: "the text in lower case",
    run: (call) => eachText(call, "str downcase", (text) => text.toLowerCase()),
  }),

  stated({
    name: "str upcase",
    family: "strings",
    summary: "the text in upper case",
    run: (call) => eachText(call, "str upcase", (text) => text.toUpperCase()),
  }),

  stated({
    name: "str trim",
    family: "strings",
    summary: "the text with its ends cleaned",
    params: [
      {
        name: "char",
        type: "string",
        required: false,
        description: "trim this character instead of the whitespace",
        short: "c",
      },
    ],
    run: (call) => {
      const asked = call.flag("char");
      const character = typeof asked === "string" ? asked : "";
      if (character === "")
        return eachText(call, "str trim", (text) => text.trim());
      return eachText(call, "str trim", (text) => {
        let start = 0;
        let end = text.length;
        while (start < end && text[start] === character) start += 1;
        while (end > start && text[end - 1] === character) end -= 1;
        return text.slice(start, end);
      });
    },
  }),

  stated({
    name: "str contains",
    family: "strings",
    summary: "whether the text holds a word",
    params: findParams("the word to look for"),
    run: (call) =>
      againstFind(
        call,
        "str contains",
        "a word to look for",
        (text, find) => text.includes(find),
      ),
  }),

  stated({
    name: "str starts-with",
    family: "strings",
    summary: "whether the text starts with a word",
    params: findParams("the words it has to start with"),
    run: (call) =>
      againstFind(
        call,
        "str starts-with",
        "a word",
        (text, find) => text.startsWith(find),
      ),
  }),

  stated({
    name: "str ends-with",
    family: "strings",
    summary: "whether the text ends with a word",
    params: findParams("the words it has to end with"),
    run: (call) =>
      againstFind(
        call,
        "str ends-with",
        "a word",
        (text, find) => text.endsWith(find),
      ),
  }),

  stated({
    name: "str replace",
    family: "strings",
    summary: "the text with one word changed to another",
    params: [
      one(
        "find",
        "string",
        true,
        "the word to replace, or the pattern with --regex",
      ),
      one("replace", "string", true, "what to write instead"),
      on("all", "every place the word stands, not just the first", "a"),
      on("regex", "read the words to find as a pattern", "r"),
    ],
    run: (call) => {
      const find = String(call.at(0, "a word to replace"));
      const into = String(call.positional[1] ?? "");
      const every = asked(call, "all", "a");
      const regex = asked(call, "regex", "r");
      const pattern = matcher(find, regex);
      return eachText(call, "str replace", (text) =>
        every
          ? text.replace(new RegExp(pattern.source, "g"), into)
          : text.replace(pattern, into),
      );
    },
  }),
];

// The rest of the family: the commands that look inside one string rather than cut
// text into rows. They are a second array in this file because `strings.ts` is the
// family rather than the array, and `register.tsx` reads both.
//
// Places count characters, not bytes, which is what a person reading the answer
// counts. A place can be negative, and then it counts back from the end, which is how
// a snippet takes the tail of a word without knowing how long that word is.
/** Two places, from the word the snippet wrote: a range, or a pair of them. */
function boundsOf(value: NuValue, name: string): { from: number; to: number } {
  if (isList(value)) {
    const places = value.items.map((row) => Number(row));
    if (places.length === 0 || places.some((place) => !Number.isFinite(place)))
      throw new NuError(
        `${name} counts between two places`,
        "write a range like 4..9, or 4..-1 for the end",
      );
    return { from: places[0], to: places[places.length - 1] };
  }
  if (typeof value === "number") return { from: value, to: value };
  const pair = /^(-?\d+)\.\.<?(-?\d+)$/.exec(String(value).trim());
  if (pair === null)
    throw new NuError(
      `${name} counts between two places`,
      `it was given ${JSON.stringify(String(value))}: write a range like 4..9`,
    );
  return { from: Number(pair[1]), to: Number(pair[2]) };
}

/** How many characters apart two words are: the changes, one at a time. */
function distanceOf(left: string, right: string): number {
  const a = [...left];
  const b = [...right];
  let previous = Array.from({ length: b.length + 1 }, (_row, at) => at);
  for (const [row, letter] of a.entries()) {
    const current = [row + 1];
    for (const [column, other] of b.entries())
      current.push(
        Math.min(
          current[column] + 1,
          previous[column + 1] + 1,
          previous[column] + (letter === other ? 0 : 1),
        ),
      );
    previous = current;
  }
  return previous[b.length];
}

export const TEXT_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "str substring",
    family: "strings",
    summary: "the part of the text between two places",
    params: [
      one(
        "range",
        "range",
        true,
        "the first and last place to keep, from zero; a negative place counts from the end",
      ),
    ],
    run: (call) => {
      const bounds = boundsOf(call.at(0, "a range like 4..9"), "str substring");
      return eachText(call, "str substring", (text) => {
        const letters = [...text];
        const from =
          bounds.from < 0
            ? Math.max(0, letters.length + bounds.from)
            : bounds.from;
        const to =
          bounds.to < 0
            ? letters.length + bounds.to
            : Math.min(letters.length - 1, bounds.to);
        if (to < from) return "";
        return letters.slice(from, to + 1).join("");
      });
    },
  }),

  stated({
    name: "str index-of",
    family: "strings",
    summary: "where the text holds a word, or -1 when it does not",
    params: [
      one("find", "string", true, "the word to look for"),
      on("ignore-case", "read the letters as they come, upper or lower", "i"),
      on("all", "every place the word stands, not just the first", "a"),
    ],
    // -1 is the answer for a word that is not there, so the snippet can ask it as a
    // number and compare, instead of reading a nothing that a later stage mistakes for
    // the first place.
    run: (call) => {
      const needle = String(call.at(0, "a word to look for"));
      if (needle === "")
        throw new NuError(
          "str index-of looks for something",
          "str index-of \"the\"",
        );
      const loose = asked(call, "ignore-case", "i");
      const every = asked(call, "all", "a");
      return eachText(call, "str index-of", (text) => {
        const hay = loose ? text.toLowerCase() : text;
        const find = loose ? needle.toLowerCase() : needle;
        const places: NuValue[] = [];
        for (
          let at = hay.indexOf(find);
          at >= 0;
          at = hay.indexOf(find, at + find.length)
        ) {
          places.push(at);
          if (!every) break;
        }
        return every ? listOf(places) : (places[0] ?? -1);
      });
    },
  }),
  stated({
    name: "str reverse",
    family: "strings",
    summary: "the text with its characters the other way round",
    run: (call) =>
      eachText(call, "str reverse", (text) => [...text].reverse().join("")),
  }),
  stated({
    name: "str distance",
    family: "strings",
    summary: "how many changes turn one word into another",
    params: [one("compare-to", "string", true, "the other word")],
    // Close enough to name a near miss: the rows a search almost matched are the rows
    // a few characters away, and counting them is cheaper than reading both words.
    run: (call) => {
      const other = String(call.at(0, "the other word"));
      return eachText(call, "str distance", (text) => distanceOf(text, other));
    },
  }),

  stated({
    name: "str lpad",
    family: "strings",
    summary: "the text with room made in front of it",
    params: [
      one("character", "string", true, "what to write into the room"),
      one("width", "int", true, "how wide the text has to come out"),
    ],
    run: (call) => padded(call, "str lpad", true),
  }),
  stated({
    name: "str rpad",
    family: "strings",
    summary: "the text with room made behind it",
    params: [
      one("character", "string", true, "what to write into the room"),
      one("width", "int", true, "how wide the text has to come out"),
    ],
    run: (call) => padded(call, "str rpad", false),
  }),
  stated({
    name: "str match",
    family: "strings",
    summary: "the parts of the text a pattern holds, one row per match",
    params: [one("find", "string", true, "the pattern to read")],
    // Every match is a row and every group in it a cell, so the pattern says what the
    // columns are and `get 0` reaches the first one. A pattern with no group answers
    // the whole match, which is what a plain search wants per hit.
    run: (call) => {
      const read = matcher(String(call.at(0, "a pattern")), true);
      const walking = new RegExp(
        read.source,
        read.flags.includes("g") ? read.flags : `${read.flags}g`,
      );
      return eachText(call, "str match", (text) =>
        listOf([
          ...text.matchAll(walking),
        ].map((hit) =>
          listOf(
            hit.length > 1
              ? hit.slice(1).map((part) => part ?? null)
              : [hit[0]],
          ),
        )),
      );
    },
  }),
];

/** The two pads write the same room on opposite sides, so they read the same words
 *  and answer the same refusal. It stands below the array so both can reach it. */
function padded(
  call: Parameters<NuCommand["run"]>[0],
  name: string,
  inFront: boolean,
): NuValue {
  const fill = String(call.at(0, "what to write into the room"));
  const width = Number(call.at(1, "how wide the text has to come out"));
  if (fill === "")
    throw new NuError(`${name} writes something into the room`, `${name} "0" 4`);
  if (!Number.isFinite(width) || width < 0)
    throw new NuError(
      `${name} counts a width of its own, not ${String(width)}`,
      `${name} "0" 4`,
    );
  return eachText(call, name, (text) => {
    const letters = [...text];
    if (letters.length >= width) return text;
    const marks = [...fill];
    const room = Array.from(
      { length: width - letters.length },
      (_row, at) => marks[at % marks.length],
    ).join("");
    return inFront ? `${room}${text}` : `${text}${room}`;
  });
}
