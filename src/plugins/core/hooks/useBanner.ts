import { useMemo, useState } from "react";
import type { PromptTemplate } from "@earendil-works/pi-coding-agent";
import type {
  BannerActions,
  BannerBlockSurface,
  BannerContext,
} from "../lib/plugin/manifest";
import {
  planBanners,
  type BannerInstance,
  type BannerPlan,
} from "../lib/banner/instances";
import { bannerSetting } from "../lib/banner/settings";
import { bannerBlocks } from "../lib/plugin/surfaces";
import { host } from "../../registry";

export interface BannerOptions {
  cwd: string;

  active: boolean;

  banners?: unknown;

  promptTemplates(): readonly PromptTemplate[];

  actions: BannerActions;
}

export interface BannerState {
  instances: readonly BannerInstance[];

  blockFor(instance: BannerInstance): BannerBlockSurface | null;

  contextFor(instance: BannerInstance): BannerContext;

  problems: readonly string[];
}

export function useBanner(options: BannerOptions): BannerState {
  const { cwd, active, promptTemplates, actions } = options;

  const [raw] = useState(() => options.banners ?? bannerSetting());
  const declared = useMemo(() => bannerBlocks(host()), []);

  const plan: BannerPlan = useMemo(
    () => planBanners(raw, declared),
    [raw, declared],
  );

  const byType = useMemo(
    () => new Map(declared.map((block) => [block.id, block])),
    [declared],
  );

  const contextFor = (instance: BannerInstance): BannerContext => ({
    cwd,
    active,
    settings: instance.settings,
    promptTemplates,
    actions,
  });

  return {
    instances: plan.instances,
    blockFor: (instance) => byType.get(instance.type) ?? null,
    contextFor,
    problems: plan.problems,
  };
}
