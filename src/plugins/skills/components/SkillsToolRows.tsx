import type { JSX } from "react";
import type { BadgeVariant, IconName } from "adwaita-gpuix";

import { ToolAnswerBody } from "../../core/components/ToolAnswerBody";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type { ToolRowTone } from "../../core/lib/ui/toolRowPaint";
import { SKILLS_LABEL } from "../constants";
import { skillsFigureOf, skillsRowsOf } from "../lib/view";

const TONES: Readonly<Record<string, ToolRowTone>> = {
  conflict: "warn",
  rejected: "warn",
};

const ICONS: Readonly<Record<string, IconName>> = {
  conflict: "warning",
  rejected: "error",
};

const VARIANTS: Readonly<Record<string, BadgeVariant>> = {
  shipped: "secondary",
  written: "outline",
};

export interface SkillsToolRowsProps {
  item: ToolTranscriptItem;
}

export function SkillsToolRows({ item }: SkillsToolRowsProps): JSX.Element {
  const figure = skillsFigureOf(item.details);

  return (
    <ToolAnswerBody
      item={item}
      view={figure}
      rows={skillsRowsOf(figure)}
      variants={VARIANTS}
      tones={TONES}
      icons={ICONS}
      error={figure === null ? "" : figure.error}
      failure={`${SKILLS_LABEL.toLowerCase()} call failed`}
    />
  );
}
