import { type JSX } from "react";
import { basename } from "node:path";
import {
  Icon,
  Sparkline,
  T,
  languageColor,
  useAdwaita,
  weeklyBuckets,
} from "adwaita-gpuix";
import type { BannerBlockSurface } from "../lib/plugin/manifest";
import { BannerBlock } from "./BannerSection";
import { useWorkspaceStatus } from "../hooks/useWorkspaceStatus";
import { useProjectMeta } from "../hooks/useProjectMeta";
import { centerRow, column, ellipsis } from "../lib/ui/layout";
import { mutedText } from "../lib/ui/theme";
import {
  STATUS_DOT,
  STATUS_DOT_RADIUS,
  glyphForText,
  headingLineBox,
  lineBox,
  titleWeight,
} from "../lib/ui/tokens";
import { useBannerRepo } from "../../vcs/hooks/useBannerRepo";
import { BANNER_REVSET } from "../../vcs/constants";

function projectFolderName(shortPath: string, cwd: string): string {
  const trimmed = shortPath.replace(/\/+$/, "");
  const tail = trimmed.slice(trimmed.lastIndexOf("/") + 1);
  return tail.length > 0 ? tail : basename(cwd);
}

const HEADER_SPARKLINE_WEEKS = 12;

export interface BannerHeaderState {
  name: string;
  path: string;
  language: string | null;
  license: string | null;

  weekly: number[];
}

function useHeaderState(cwd: string, active: boolean): BannerHeaderState {
  const workspace = useWorkspaceStatus(cwd);
  const meta = useProjectMeta(cwd);

  const repo = useBannerRepo(cwd, BANNER_REVSET, active);
  return {
    name: projectFolderName(workspace.projectPath, cwd),
    path: workspace.projectPath,
    language: meta.language,
    license: meta.license,
    weekly:
      repo.root === null
        ? []
        : weeklyBuckets(repo.changes, HEADER_SPARKLINE_WEEKS),
  };
}

function BannerHeader(props: BannerHeaderState): JSX.Element {
  const t = useAdwaita();
  const dot = languageColor(props.language);
  const facts: string[] = [];
  if (props.language !== null) facts.push(props.language);
  if (props.license !== null) facts.push(props.license);
  return (
    <BannerBlock top="md" bottom="none" gap={0}>
      <div style={centerRow(t.space.lg, { width: "100%" })}>
        <div
          style={column(t.space.xs, {
            flexGrow: 1,
            flexBasis: 0,
            minWidth: 0,
          })}
        >
          <div style={centerRow(t.space.sm)}>
            <Icon
              name="folder"
              size={glyphForText(t.type.title4)}
              color={mutedText(t)}
              style={{ flexShrink: 0 }}
            />
            <T
              size="title4"
              weight={titleWeight(t)}
              color={t.color.text.primary}
              style={ellipsis({ lineHeight: headingLineBox(t, t.type.title4) })}
            >
              {props.name}
            </T>
          </div>
          {facts.length === 0 ? null : (
            <div style={centerRow(t.space.sm)}>
              {dot !== null ? (
                <div
                  style={{
                    width: STATUS_DOT,
                    height: STATUS_DOT,
                    borderRadius: STATUS_DOT_RADIUS,
                    backgroundColor: dot,
                    flexShrink: 0,
                    pointerEvents: "none",
                  }}
                />
              ) : null}
              <T
                size="caption"
                color={mutedText(t)}
                style={{
                  lineHeight: lineBox(t, "caption"),
                  whiteSpace: "nowrap",
                  textOverflow: "ellipsis",
                  overflow: "hidden",
                }}
              >
                {facts.join(" · ")}
              </T>
            </div>
          )}
        </div>
        {props.weekly.length === 0 ? null : (
          <Sparkline
            values={props.weekly}
            color={t.color.functional.success}
            style={{ pointerEvents: "none", flexShrink: 0 }}
          />
        )}
      </div>
    </BannerBlock>
  );
}

export const bannerHeaderBlock: BannerBlockSurface<
  Record<string, never>,
  BannerHeaderState
> = {
  id: "header",
  use: ({ cwd, active }) => useHeaderState(cwd, active),
  content: (state) => <BannerHeader {...state} />,
};
