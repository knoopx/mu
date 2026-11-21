import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll } from "../../../../test/harness";
import { logScene, platesAround } from "../../../../test/stage/log";
import { guardrailsScene } from "../../../../test/fixtures/guardrails";

afterEach(releaseAll);

describe("a stopped call", () => {
  test("the row carries the reason, the rule and the domain it came from", async () => {
    const screen = await logScene({ items: guardrailsScene() });
    expect(screen.says("Guardrail pkg-npm · package-manager")).toBe(true);
    expect(
      screen.says("Use Bun equivalents: `bun add`, `bun run`, `bun install`"),
    ).toBe(true);

    expect(screen.mentions("Use Bun equivalents")).toBe(1);

    expect(screen.mentions("blocked(guardrails")).toBe(0);

    expect(screen.mentions("npm i zod")).toBe(1);
  });

  test("two rules, two reasons, each standing on its own call", async () => {
    const screen = await logScene({ items: guardrailsScene() });
    expect(screen.says("Guardrail pkg-global · package-manager")).toBe(true);
    expect(
      screen.says(
        "Install packages locally in the project with `bun add <package>`, not globally",
      ),
    ).toBe(true);

    expect(screen.countOf("Guardrail pkg-npm · package-manager")).toBe(1);
    expect(screen.countOf("Guardrail pkg-global · package-manager")).toBe(1);
    expect(screen.says("installed zod@4.6.7")).toBe(true);
    expect(screen.mentions("Guardrail ")).toBe(2);
  });

  test("the reason stands under the call it stopped, not above it", async () => {
    const screen = await logScene({ items: guardrailsScene() });
    const command = screen.ink("npm i zod");
    const reason = screen.ink("Guardrail pkg-npm · package-manager");
    expect(reason.y).toBeGreaterThan(command.y);

    const next = screen.ink("bun add -g eslint");
    expect(reason.y).toBeLessThan(next.y);
  });

  test("the reason wears the stopped call's tinted plate, and stands on one of them", async () => {
    const screen = await logScene({ items: guardrailsScene() });

    const stopped = platesAround(screen, "Use Bun equivalents");
    expect(stopped).toHaveLength(1);

    const answered = platesAround(screen, "installed zod@4.6.7");
    expect(answered).toHaveLength(1);
    expect(stopped[0]!.element.style.backgroundColor).not.toEqual(
      answered[0]!.element.style.backgroundColor,
    );

    const other = platesAround(
      screen,
      "Install packages locally in the project",
    );
    expect(other).toHaveLength(1);
    expect(other[0]!.element.style.backgroundColor).toEqual(
      stopped[0]!.element.style.backgroundColor,
    );
  });
});
