// `do`, run as snippets. Every expected answer is one `do_.rs` states in its own
// `examples` block, read off `crates/nu-cmd-lang/src/core_commands/do_.rs`.
import { describe, expect, test } from "vitest";
import { CORE_COMMANDS } from "./core";
import { answered, refusedWith } from "../test/snippets";

const here = [...CORE_COMMANDS];
const ran = (snippet: string) => answered(snippet, here);
const refused = (snippet: string) => refusedWith(snippet, here);

describe("do runs the closure it is given", () => {
  test("a body with no parameters", async () => {
    expect(await ran("do { 1 + 1 }")).toBe(2);
  });

  test("the words after the closure are its parameters", async () => {
    expect(await ran("do {|x| 100 + $x } 77")).toBe(177);
  });

  test("two parameters, two words", async () => {
    expect(await ran("do {|x, y| $x + $y } 77 100")).toBe(177);
  });

  test("a pipeline supplies the parameter when no word does", async () => {
    expect(await ran("77 | do { 100 + $in }")).toBe(177);
  });

  test("a closure held in a variable runs too", async () => {
    expect(await ran('let text = "I am enclosed"; let hello = {|| $text }; do $hello')).toBe(
      "I am enclosed",
    );
  });
});

describe("do --ignore-errors", () => {
  test("the refusal is swallowed and nothing is answered", async () => {
    expect(await ran("do --ignore-errors { nope-not-a-command }")).toBeNull();
  });

  test("the short spelling stands for the same thing", async () => {
    expect(await ran("do -i { nope-not-a-command }")).toBeNull();
  });

  test("without it the refusal reaches the person", async () => {
    await expect(refused("do { nope-not-a-command }")).resolves.toContain("nope-not-a-command");
  });
});

describe("the switches that have nothing here to point at", () => {
  test("--capture-errors says why, rather than answering something", async () => {
    await expect(refused("do --capture-errors { 1 }")).resolves.toContain("no error value");
  });

  test("--env says why, rather than being read and ignored", async () => {
    await expect(refused("do --env { 1 }")).resolves.toContain("$env");
  });

  test("a word that is not a closure is refused", async () => {
    await expect(refused("do 42")).resolves.toContain("closure");
  });
});