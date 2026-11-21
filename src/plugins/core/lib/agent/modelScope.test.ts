import { expect, test } from "bun:test";
import type { ScopedModel } from "@earendil-works/pi-coding-agent";
import { enabledModelScope, inScope } from "./modelScope";

type CatalogueModel = ScopedModel["model"];

const model = (provider: string, id: string, name: string): CatalogueModel =>
  ({ provider, id, name }) as unknown as CatalogueModel;

const CATALOGUE: CatalogueModel[] = [
  model("local", "Qwen3.8-FN-GSQ-RCO-IQ3_S", "Qwen3.8 · llama.cpp"),
  model("deepseek", "deepseek-v4.1-flash", "DeepSeek V4.1 Flash"),
  model("deepseek", "deepseek-v4-pro", "DeepSeek V4 Pro"),
  model("openrouter", "anthropic/claude-sonnet-4.5", "Claude Sonnet 4.5"),
];

const catalogue = () => CATALOGUE;

test("a config that names no models leaves the panel unscoped", async () => {
  expect(await enabledModelScope(undefined, catalogue)).toEqual({
    models: [],
    warnings: [],
  });
  expect(await enabledModelScope([], catalogue)).toEqual({
    models: [],
    warnings: [],
  });
});

test("the config's enabledModels become the scope, in the order it lists them", async () => {
  const scope = await enabledModelScope(
    ["local/Qwen3.8-FN-GSQ-RCO-IQ3_S", "deepseek/deepseek-v4.1-flash"],
    catalogue,
  );
  expect(scope.warnings).toEqual([]);
  expect(
    scope.models.map((entry) => `${entry.model.provider}/${entry.model.id}`),
  ).toEqual(["local/Qwen3.8-FN-GSQ-RCO-IQ3_S", "deepseek/deepseek-v4.1-flash"]);
});

test("a pattern may be a glob, and it brings every model it matches", async () => {
  const scope = await enabledModelScope(["deepseek/*"], catalogue);
  expect(scope.models.map((entry) => entry.model.id)).toEqual([
    "deepseek-v4.1-flash",
    "deepseek-v4-pro",
  ]);
});

test("a pattern the catalogue holds no model for warns and adds nothing", async () => {
  const scope = await enabledModelScope(["nope/ghost-9"], catalogue);
  expect(scope.models).toEqual([]);
  expect(scope.warnings.join("\n")).toContain("ghost-9");
});

test("a scope chooses the list; no scope keeps every model reachable", () => {
  const scoped: ScopedModel[] = [{ model: CATALOGUE[0]! }];
  expect(inScope(scoped, CATALOGUE)).toEqual([CATALOGUE[0]]);
  expect(inScope<ScopedModel["model"]>([], CATALOGUE)).toEqual(CATALOGUE);
});
