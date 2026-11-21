import { describe, expect, test } from "vitest";
import {
  askProjectText,
  forgetProjectText,
  heldProjectText,
  onProjectText,
  projectTextFresh,
} from "./projectText";

// A reader over a staged set of files. The cache hands a reader the absolute path
// it holds a file under, so the staged names are matched at their end.
const stagedReader = (names: string[]) => {
  const calls: string[] = [];
  return {
    calls,
    read: (path: string): string | null => {
      calls.push(path);
      return names.some((name) => path.endsWith(name))
        ? `text of ${path}`
        : null;
    },
  };
};

describe("the project text cache", () => {
  test("a file is held once its read has landed", async () => {
    const plan = "src/engine/plan.ts";
    const reader = stagedReader([plan]);

    await askProjectText(reader.read, plan);

    expect(heldProjectText(plan)).toBe(
      `text of ${process.cwd()}/${plan}`,
    );
    expect(reader.calls.length).toBe(1);
  });

  test("nothing is held while a read stands, so no paint is held up", async () => {
    const slow = "src/engine/slow.ts";
    let letItLand = (): void => {};
    const landed = new Promise<void>((done) => {
      letItLand = done;
    });

    const asking = askProjectText(async () => {
      await landed;
      return "at last";
    }, slow);

    expect(heldProjectText(slow)).toBeNull();

    letItLand();
    await asking;

    expect(heldProjectText(slow)).toBe("at last");
  });

  test("one read stands per file, however many rows ask for it", async () => {
    const shared = "src/engine/shared.ts";
    const reader = stagedReader([shared]);

    const first = askProjectText(reader.read, shared);
    const second = askProjectText(reader.read, shared);
    await Promise.all([first, second]);

    expect(reader.calls.length).toBe(1);
    expect(heldProjectText(shared)).not.toBeNull();
  });

  test("a file held fresh answers a later row without another read", async () => {
    const held = "src/engine/held.ts";
    const reader = stagedReader([held]);

    await askProjectText(reader.read, held);
    expect(projectTextFresh(held)).toBe(true);

    await askProjectText(reader.read, held);
    expect(reader.calls.length).toBe(1);
    expect(heldProjectText(held)).not.toBeNull();
  });

  test("a file that could not be opened is held as nothing, and not chased", async () => {
    const gone = "src/engine/gone.ts";
    const reader = stagedReader([]);

    await askProjectText(reader.read, gone);
    expect(heldProjectText(gone)).toBeNull();

    await askProjectText(reader.read, gone);
    expect(projectTextFresh(gone)).toBe(true);
    expect(reader.calls.length).toBe(1);
  });

  test("a read that threw is held as nothing too, so no row keeps asking", async () => {
    const broken = "src/engine/broken.ts";
    let tries = 0;

    const failing = (): string | null => {
      tries += 1;
      throw new Error("the disk refused");
    };

    await askProjectText(failing, broken);
    await askProjectText(failing, broken);

    expect(heldProjectText(broken)).toBeNull();
    expect(tries).toBe(1);
  });

  test("a row watching a file is told when it lands", async () => {
    const watched = "src/engine/watched.ts";
    const told: (string | null)[] = [];
    const release = onProjectText(watched, (text) => told.push(text));

    await askProjectText(() => "arrived", watched);

    expect(told).toEqual(["arrived"]);
    release();
  });

  test("a row that stopped watching is told nothing", async () => {
    const left = "src/engine/left.ts";
    const told: (string | null)[] = [];
    onProjectText(left, (text) => told.push(text))();

    await askProjectText(() => "arrived", left);

    expect(told).toEqual([]);
  });

  test("forgetting a file lets the next read see what replaced it", async () => {
    const rewritten = "src/engine/rewritten.ts";
    const reads = ["first", "second"];
    let taken = 0;

    await askProjectText(() => reads[taken++], rewritten);
    expect(heldProjectText(rewritten)).toBe("first");

    forgetProjectText(rewritten);
    expect(heldProjectText(rewritten)).toBeNull();

    await askProjectText(() => reads[taken++], rewritten);
    expect(heldProjectText(rewritten)).toBe("second");
  });

  test("an empty path asks the disk for nothing", async () => {
    const reader = stagedReader([]);

    await askProjectText(reader.read, "  ");

    expect(reader.calls.length).toBe(0);
  });
});
