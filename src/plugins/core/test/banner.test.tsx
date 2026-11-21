import { afterEach, describe, expect, test } from "bun:test";
import { type JSX } from "react";

import { Banner } from "../components/Banner";
import {
  ProjectSourceProvider,
  type ProjectSource,
} from "../components/ProjectSource";
import {
  RepoSourceProvider,
  type RepoSource,
} from "../../vcs/components/RepoSource";
import { STAGE_SOURCE } from "../../../../test/fixtures/stage";
import { BANNER_REPO } from "../../../../test/fixtures/bannerRepo";
import { PROMPT_TEMPLATES } from "../../../../test/fixtures/project";
import { PAGE_INSET } from "../lib/ui/transcriptLayout";
import {
  releaseAll,
  stage,
  type Screen,
  type StageOptions,
} from "../../../../test/harness";

afterEach(releaseAll);

const WINDOW = { width: 1280, height: 900 };

const NO_REPO: RepoSource = {
  ...BANNER_REPO,
  workspaceRoot: () => null,
};

const STACK = ["header", "activity", "changes"];

interface Scene {
  banners?: unknown;
  repo?: RepoSource;
  project?: ProjectSource;
  asked?: string[];
}

const SCENE = (props: Scene): Scene => ({
  ...props,
  banners: props.banners ?? STACK,
});

const BannerScene = (props: Scene): JSX.Element => (
  <ProjectSourceProvider source={props.project ?? STAGE_SOURCE}>
    <RepoSourceProvider source={props.repo ?? BANNER_REPO}>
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
          promptTemplates={() => PROMPT_TEMPLATES}
          sendInstruction={(text) => (props.asked ?? []).push(text)}
        />
      </div>
    </RepoSourceProvider>
  </ProjectSourceProvider>
);

const paint = async (
  props: Scene = {},
  options: StageOptions = {},
): Promise<Screen> =>
  stage(BannerScene(SCENE(props)), { ...WINDOW, ...options });

describe("the banner's stack", () => {
  test("names the folder, what it is written in, and how busy it has been", async () => {
    const screen = await paint();
    expect(screen.says("mu")).toBe(true);
    expect(screen.says("TypeScript")).toBe(true);

    const wide = screen
      .every("img")
      .map((element) => screen.boundsOf(element))
      .filter((box) => box !== null && box.width >= 80);
    expect(wide.length).toBeGreaterThan(0);
  });

  test("stacks the folder's facts under its name, not beside it", async () => {
    const screen = await paint({ banners: ["header"] });
    const name = screen.ink("mu");
    const facts = screen.ink("TypeScript");
    expect(facts.y).toBeGreaterThan(name.y + name.height / 2);

    const wide = screen
      .every("img")
      .map((element) => screen.boundsOf(element))
      .filter((box) => box !== null && box.width >= 80);
    expect(wide).toHaveLength(1);
    expect(wide[0]!.x).toBeGreaterThan(name.x);
  });

  test("names what has happened here, and how much of it", async () => {
    const screen = await paint();
    expect(screen.says("Activity")).toBe(true);
    expect(screen.says("26 weeks")).toBe(true);
  });

  test("the feed of activity stands above the feed of changes", async () => {
    const screen = await paint();
    expect(screen.ink("Activity").y).toBeLessThan(screen.ink("Changes").y);
  });

  test("a settings list that names nothing draws nothing", async () => {
    const screen = await paint({ banners: [] });
    expect(screen.says("Changes")).toBe(false);
    expect(screen.says("Activity")).toBe(false);
    expect(screen.says("TypeScript")).toBe(false);
  });

  test("the settings list is the order the screen stands in", async () => {
    const screen = await paint({ banners: ["changes", "header"] });
    expect(screen.ink("TypeScript").y).toBeGreaterThan(screen.ink("Changes").y);
  });

  test("a block can stand twice, and each copy is its own", async () => {
    const screen = await paint({
      banners: [
        { banner: "changes", settings: { count: 2 } },
        { banner: "changes", settings: { count: 3 } },
      ],
    });
    expect(screen.countOf("Changes")).toBe(2);
  });

  test("a block named by nobody is said, not skipped in silence", async () => {
    const screen = await paint({ banners: ["header", "chagnes"] });
    expect(screen.says("chagnes")).toBe(true);
    expect(screen.says("Changes")).toBe(false);
  });

  test("outside a repository the repo blocks are simply absent", async () => {
    const screen = await paint({ repo: NO_REPO });
    expect(screen.says("mu")).toBe(true);
    expect(screen.says("Changes")).toBe(false);
    expect(screen.says("Activity")).toBe(false);

    const wide = screen
      .every("img")
      .map((element) => screen.boundsOf(element))
      .filter((box) => box !== null && box.width >= 80);
    expect(wide.length).toBe(0);
  });
});

describe("the change feed, drawn by the plugin that owns the repository", () => {
  test("shows the recent changes with their bookmarks", async () => {
    const screen = await paint();
    expect(
      screen.says(
        "fix(ask): reserve the hint strip in the ask panel's row count",
      ),
    ).toBe(true);
    expect(screen.says("tpqzuxvm")).toBe(true);

    expect(screen.says("main")).toBe(true);
    expect(screen.says("origin/release")).toBe(true);
  });

  test("its count is the instance's, not the block's", async () => {
    const full = await paint();
    expect(
      full.says("fix(attachments): anchor the photo strip crop on the frame"),
    ).toBe(true);

    const two = await paint({
      banners: [{ banner: "changes", settings: { count: 2 } }],
    });
    expect(
      two.says("fix(attachments): anchor the photo strip crop on the frame"),
    ).toBe(false);
  });

  test("picking a change asks the agent about that change", async () => {
    const asked: string[] = [];
    const screen = await paint({ asked });
    await screen.clickOn(
      "fix(ask): reserve the hint strip in the ask panel's row count",
    );
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("change tpqzuxvm");
  });
});
