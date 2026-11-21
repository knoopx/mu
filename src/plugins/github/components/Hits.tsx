import type { JSX } from "react";
import { Icon, T, useAdwaita, type IconName } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import {
  HAIRLINE,
  MARKER_GLYPH,
  MARK_LABEL_GAP,
  ROW_DETAIL,
  ROW_LEAD,
  emphasisWeight,
  monoTextWidth,
} from "../../core/lib/ui/tokens";
import { mutedText } from "../../core/lib/ui/theme";
import {
  toolBodyColumn,
  toolMonoOneLine,
  toolOneLine,
} from "../../core/lib/ui/toolRows";
import { humanCount } from "../lib/format";
import type { GithubCall, GithubRow } from "../types";

const MARK_OF_KIND: Readonly<Record<string, IconName>> = {
  repositories: "code",
  code: "description",
  issues: "forum",
  commits: "commit",
  users: "person",
};

interface Hit {
  title: string;
  subtitle: string;
  mark: IconName;

  figure: string;

  unit: string;
  caption: string;
}

function hitOf(kind: string, row: GithubRow): Hit {
  if (kind === "code")
    return {
      title: row.name,
      subtitle: row.detail,
      mark: "description",
      figure: "",
      unit: "",
      caption: "",
    };
  if (kind === "issues")
    return {
      title: row.name,
      subtitle: row.detail,
      mark: row.state === "closed" ? "block" : "forum",
      figure: row.figure,
      unit: "replies",
      caption: "",
    };
  if (kind === "commits")
    return {
      title: row.detail === "" ? row.name : row.detail,
      subtitle: row.state === "" ? row.name : `${row.name} in ${row.state}`,
      mark: "commit",
      figure: "",
      unit: "",
      caption: "",
    };
  if (kind === "users")
    return {
      title: row.name,
      subtitle: row.detail,
      mark: "person",
      figure: row.figure,
      unit: "repositories",
      caption: row.state,
    };

  return {
    title: row.name,
    subtitle: row.detail,
    mark: MARK_OF_KIND[kind] ?? "code",
    figure: row.figure,
    unit: "stars",
    caption: "",
  };
}

const hitRow = (t: ReturnType<typeof useAdwaita>): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",

  gap: MARK_LABEL_GAP,
  minWidth: 0,
  flexShrink: 0,
});

export function Hits({ call }: { call: GithubCall }): JSX.Element | null {
  const t = useAdwaita();
  if (call.rows.length === 0) return null;

  const hits = call.rows.map((row) => hitOf(call.target, row));
  const widest = hits.reduce(
    (wide, hit) =>
      Math.max(
        wide,
        hit.figure === "" ? 0 : hit.figure.length + hit.unit.length + 2,
      ),
    0,
  );
  const column = monoTextWidth(t, Math.max(widest, 6));

  return (
    <div style={{ ...toolBodyColumn, gap: 0, minWidth: 0 }}>
      {hits.map((hit, index) => (
        <div
          key={`${hit.title}-${String(index)}`}
          style={{
            paddingTop: t.space.sm,
            paddingBottom: t.space.sm,
            borderTopWidth: index === 0 ? 0 : HAIRLINE,
            borderColor: t.color.divider.default,
            minWidth: 0,
            flexShrink: 0,
          }}
        >
          <div style={hitRow(t)}>
            <Icon
              name={hit.mark}
              size={MARKER_GLYPH}
              color={mutedText(t)}
              style={{ flexShrink: 0 }}
            />
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 2,
                minWidth: 0,
                flexShrink: 1,
              }}
            >
              <T
                size={ROW_LEAD}
                weight={emphasisWeight(t)}
                color={t.color.text.primary}
                style={toolOneLine}
              >
                {hit.title}
              </T>
              {hit.subtitle === "" ? null : (
                <T
                  size={ROW_DETAIL}
                  color={mutedText(t)}
                  style={toolMonoOneLine(t)}
                >
                  {hit.subtitle}
                </T>
              )}
            </div>
            <div style={{ flexGrow: 1, minWidth: t.space.sm }} />
            {hit.figure === "" && hit.caption === "" ? null : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  gap: 2,
                  minWidth: column,
                  flexShrink: 0,
                }}
              >
                {hit.caption === "" ? null : (
                  <T
                    size="caption"
                    color={mutedText(t)}
                    style={{ whiteSpace: "nowrap" }}
                  >
                    {hit.caption}
                  </T>
                )}
                {hit.figure === "" ? null : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "row",
                      alignItems: "baseline",
                      gap: t.space.xs,
                    }}
                  >
                    <T
                      size={ROW_DETAIL}
                      color={t.color.text.primary}
                      style={{
                        fontFamily: t.type.fontFamilyMono,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {humanCount(hit.figure)}
                    </T>
                    <T
                      size="micro"
                      color={mutedText(t)}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {hit.unit}
                    </T>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
