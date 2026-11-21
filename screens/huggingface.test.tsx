import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { HF_FETCH_ITEM, HF_SEARCH_ITEM } from "../test/fixtures/hub";

screenTest(
  "models by licence, downloads and task, and one model in full",
  async () => {
    const screen = await window({
      items: [HF_SEARCH_ITEM, HF_FETCH_ITEM],
    });
    expect(screen.says("Qwen/Qwen2.5-Coder-7B-Instruct")).toBe(true);
    await frame("huggingface", screen, WINDOW);
  },
);
