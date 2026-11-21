// The language a page of answer words is read in, named only by the files the
// run read.
import { describe, expect, test } from "vitest";
import { sourceLanguageOf } from "./language";

describe("naming the language of a page of answer words", () => {
  test("one file read, and its name says the language", () => {
    expect(sourceLanguageOf(["/mu/app/widget.ts"])).toBe("typescript");
    expect(sourceLanguageOf(["notes.sh"])).toBe("bash");
  });

  test("several reads that agree still name one language", () => {
    expect(sourceLanguageOf(["a.ts", "b.ts", "c.ts"])).toBe("typescript");
  });

  test("two languages name nothing, and a name that says nothing does", () => {
    expect(sourceLanguageOf(["a.ts", "main.rs"])).toBe("");
    expect(sourceLanguageOf(["notes.md", "a.ts"])).toBe("");
  });

  test("a run that read no file names nothing", () => {
    expect(sourceLanguageOf([])).toBe("");
  });
});
