import { definePlugin } from "../core/lib/plugin/manifest";
import { PlanToolRows, planToolPreviewOf } from "./components/PlanToolRows";
import { PLAN_COMPACT_COMMAND, PLAN_COMPACT_ICON } from "./constants";
import { isPlanTool } from "./lib/planCall";
import { stepCompaction } from "./lib/planCompact";
import { planExtension } from "./lib/planExtension";
import { planTool } from "./tools/plan";

export const planningPlugin = definePlugin(
  "planning",
  {
    title: "Plans",
    summary: "Writes the plan's steps down in order, and times each of them.",
    icon: "checklist",
    category: "agent",
  },
  (app) => {
    app.tools.register(planTool);

    app.extensions.register(planExtension);

    app.log.rows({
      key: "plan",
      owns: isPlanTool,
      body: (item) => <PlanToolRows item={item} />,
      preview: planToolPreviewOf,
    });

    app.composer.command({
      name: PLAN_COMPACT_COMMAND,
      description: "Switch compacting the context when a step starts",
      icon: PLAN_COMPACT_ICON,

      act: (toast) => toast(stepCompaction.toggle()),
    });
  },
);
