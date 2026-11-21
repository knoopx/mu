import { afterEach, describe, expect, test } from "bun:test";
import { type JSX } from "react";
import type { PromptTemplate } from "@earendil-works/pi-coding-agent";
import { buildTheme } from "adwaita-gpuix";

import { Banner } from "../../core/components/Banner";
import { PAGE_INSET } from "../../core/lib/ui/transcriptLayout";
import { figureChipFill, paneFill } from "../../core/lib/ui/theme";
import { PILL_HEIGHT } from "../../core/lib/ui/tokens";
import { PROMPT_TEMPLATES } from "../../../../test/fixtures/project";
import {
  plateOf,
  releaseAll,
  stage,
  type Screen,
  type StageOptions,
} from "../../../../test/harness";

afterEach(releaseAll);

const WINDOW = { width: 1280, height: 900 };

/** A template that reached the session from this plugin's own folder. */
const muTemplate = (name: string, description: string): PromptTemplate => ({
  name,
  description,
  content: `${description}: $@`,
  sourceInfo: {
    path: `.mu/prompts/${name}.md`,
    source: "extension:mu",
    scope: "temporary",
    origin: "top-level",
  },
  filePath: `.mu/prompts/${name}.md`,
});

interface Scene {
  banners?: unknown;
  templates?: readonly PromptTemplate[];
  sent?: string[];
}

const SCENE = (props: Scene): Scene => ({
  ...props,
  banners: props.banners ?? ["prompts"],
  templates: props.templates ?? PROMPT_TEMPLATES,
});

const BannerScene = (props: Scene): JSX.Element => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      width: WINDOW.width,
      height: WINDOW.height,
      paddingLeft: PAGE_INSET,
      paddingRight: PAGE_INSET,
    }}
  >
    <Banner
      cwd="/repo"
      banners={props.banners}
      promptTemplates={() => props.templates ?? PROMPT_TEMPLATES}
      sendInstruction={(text) => (props.sent ?? []).push(text)}
    />
  </div>
);

const paint = async (
  props: Scene = {},
  options: StageOptions = {},
): Promise<Screen> =>
  stage(BannerScene(SCENE(props)), { ...WINDOW, ...options });

describe("the command pills the prompt files earn", () => {
  test("the pill prints the prompt's name, and no slot for an argument", async () => {
    const screen = await paint();

    expect(screen.countOf("describe")).toBe(1);
    expect(screen.countOf("shots")).toBe(1);
    expect(screen.countOf("<path>")).toBe(0);
    expect(screen.says("/describe")).toBe(false);

    expect(screen.says("Start here")).toBe(false);
    expect(screen.says("prompt templates")).toBe(false);
  });

  test("no sentence is printed beside a pill", async () => {
    const screen = await paint();
    expect(screen.says("Render one story and read the shot")).toBe(false);
    expect(screen.says("Typecheck, then render the stories that changed")).toBe(
      false,
    );
  });

  test("a project's own template is offered before the config's", async () => {
    const screen = await paint();

    const at = (word: string): number => screen.ink(word).x;
    expect(at("describe")).toBeLessThan(at("shots"));
    expect(at("shots")).toBeLessThan(at("capture"));
    expect(at("capture")).toBeLessThan(at("gate"));
  });

  test("the folder's own mu templates stand with the config's", async () => {
    const screen = await paint({
      templates: [...PROMPT_TEMPLATES, muTemplate("sweep", "Tidy the copy")],
    });

    expect(screen.countOf("sweep")).toBe(1);
    expect(screen.ink("gate").x).toBeLessThan(screen.ink("sweep").x);
  });

  test("its pill stands on a plate the page cannot swallow", async () => {
    for (const scheme of ["nightsky", "light", "dark"] as const) {
      const screen = await paint({}, { scheme });
      const t = buildTheme(scheme, null);
      const plate = plateOf(screen, screen.ink("describe"));
      const fill = String(plate?.style.backgroundColor ?? "");
      expect(fill).toBe(figureChipFill(t));
      expect(fill).not.toBe(paneFill(t));

      const bounds = plate === null ? null : screen.boundsOf(plate);
      expect(bounds?.height).toBe(PILL_HEIGHT);
      expect(bounds?.width ?? 0).toBeGreaterThan(PILL_HEIGHT);
    }
  });

  test("its limit is the instance's, and the line under the pills teaches the key", async () => {
    const screen = await paint({
      banners: [{ banner: "prompts", settings: { limit: 2 } }],
    });
    expect(screen.countOf("describe")).toBe(1);
    expect(screen.countOf("shots")).toBe(1);
    expect(screen.countOf("review")).toBe(0);

    expect(screen.says("+3 more templates")).toBe(false);
    expect(screen.says("the command list runs the prompts")).toBe(true);
  });

  test("picking a pill sends the file's own words, and starts the run", async () => {
    const sent: string[] = [];
    const screen = await paint({ sent });
    await screen.clickOn("gate");
    expect(sent).toEqual([
      "Typecheck, then render the stories that changed: $@",
    ]);
  });

  test("a session with no templates draws no row", async () => {
    const screen = await paint({ templates: [] });
    expect(screen.countOf("describe")).toBe(0);
    expect(screen.says("the command list runs the prompts")).toBe(false);
  });
});
