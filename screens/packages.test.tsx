import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { NPM_PACKAGE_ITEM, NPM_SEARCH_ITEM } from "../test/fixtures/hub";
import { userTurn } from "../test/fixtures/turn";

screenTest(
  "a package with its version, its publisher and its licence",
  async () => {
    const registry = {
      items: [
        userTurn(
          "u-npm-csv",
          "what parses csv on npm, and is the first one safe to depend on — licence and dependencies",
          0,
        ),
        NPM_SEARCH_ITEM,
        NPM_PACKAGE_ITEM,
      ],
    };
    const screen = await window(registry);
    // The row draws its own shape: the search ranks six packages, and the
    // record answers with its version, releases, downloads and size.
    expect(screen.says("csv-parse")).toBe(true);
    expect(screen.says("found")).toBe(true);
    expect(screen.says("ships 3 recent releases")).toBe(true);
    expect(screen.says("8.4M/wk")).toBe(true);
    await frame("packages", screen, WINDOW);
  },
);
