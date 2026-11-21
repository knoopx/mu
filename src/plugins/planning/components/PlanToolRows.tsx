import type { JSX } from "react";
import type { IconName } from "adwaita-gpuix";

import { ToolAnswerBody } from "../../core/components/ToolAnswerBody";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import { counted } from "../../core/lib/agent/toolText";
import {
  headerLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";
import { type ToolRowTone } from "../../core/lib/ui/toolRowPaint";
import { PLAN_TOOL } from "../constants";
import { PlanLane } from "./PlanLane";
import { planLaneRowsOf } from "../lib/times";
import { activeStepOf, planIsDone } from "../lib/steps";
import {
  planBadRowsOf,
  planFailureLine,
  planToolViewOf,
  type PlanToolView,
} from "../lib/toolView";

const RUNNING_TEXT: Record<string, string> = {
  [PLAN_TOOL]: "writing the plan",
};

const EMPTY_TEXT: Record<string, string> = {
  [PLAN_TOOL]: "the plan was cleared",
};

const PLAN_WORDS: ToolPreviewVocabulary = {
  running: RUNNING_TEXT,
  runningDefault: "writing the plan",
  clean: ["empty"],
  empty: EMPTY_TEXT,
  emptyDefault: "no steps",
  stated: {},
};

const PLAN_STATUS_TONES: Readonly<Record<string, ToolRowTone>> = {
  empty: "neutral",
  failed: "bad",
};

const PLAN_STATUS_ICONS: Readonly<Record<string, IconName>> = {
  empty: "info",
  failed: "close",
};

export const planToolPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(
    item,
    planToolViewOf(item.name, item.args, item.details, item.status),
    PLAN_WORDS,
    headOf,
  );

function headOf(_tool: string, view: PlanToolView): string {
  const { plan } = view;

  if (plan.status === "failed") return planFailureLine(plan);
  if (planIsDone(plan))
    return headerLineOf(`${counted(plan.counts.total, "step")} done`, []);

  const active = activeStepOf(plan);
  return headerLineOf(
    active === null
      ? counted(plan.counts.total, "step")
      : `${String(plan.counts.completed)}/${String(plan.counts.total)} · ${active.content}`,
    [],
  );
}

function statedOf(view: PlanToolView): string {
  if (view.plan.status === "failed") return "";
  return view.status === "empty" ? view.plan.error : "";
}

export interface PlanToolRowsProps {
  item: ToolTranscriptItem;
}

export function PlanToolRows({ item }: PlanToolRowsProps): JSX.Element {
  const view = planToolViewOf(item.name, item.args, item.details, item.status);

  return (
    <ToolAnswerBody
      item={item}
      view={view}
      rows={
        view === null || view.plan.status !== "failed"
          ? []
          : planBadRowsOf(view.plan)
      }
      extra={
        view === null ||
        view.plan.status === "failed" ||
        view.plan.steps.length === 0
          ? null
          : (() => {
              const lane = planLaneRowsOf(view.plan, Date.now());
              return <PlanLane rows={lane.rows} live={lane.live} />;
            })()
      }
      error={view === null ? "" : statedOf(view)}
      failure={`${PLAN_TOOL} failed`}
      tones={PLAN_STATUS_TONES}
      icons={PLAN_STATUS_ICONS}
    />
  );
}
