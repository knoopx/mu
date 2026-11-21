import { type JSX } from "react";
import { Type } from "typebox";
import {
  ContributionHeatmap,
  GraphGutter,
  Icon,
  ListRow,
  RowShell,
  Sparkline,
  T,
  formatCount,
  generateGraphData,
  graphLaneCount,
  humanizeAgo,
  tsToMs,
  useAdwaita,
  weeklyBuckets,
  buildActivityModel,
  type AdwaitaTheme,
  type GraphNode,
  type HeatWeek,
} from "adwaita-gpuix";
import {
  BannerBlock,
  BannerSectionTitle,
} from "../../core/components/BannerSection";
import { chipGroup } from "../../core/lib/ui/chips";
import { mutedText } from "../../core/lib/ui/theme";
import {
  MARKER_GLYPH,
  ROW_HEIGHT,
  monoTextWidth,
} from "../../core/lib/ui/tokens";
import { ellipsisFill } from "../../core/lib/ui/layout";
import type {
  BannerBlockSurface,
  BannerContext,
} from "../../core/lib/plugin/manifest";
import { BookmarkChip } from "./BookmarkChip";
import { useBannerRepo, type BannerRepoState } from "../hooks/useBannerRepo";
import { bannerFeed, type BannerFeedRow } from "../lib/bannerRepo";
import {
  BANNER_FEED_COUNT,
  BANNER_REVSET,
  BANNER_WEEKS,
  hasNoDescription,
  SHORT_CHANGE_ID,
} from "../constants";

const feedIdOf = (row: BannerFeedRow): string =>
  row.change.change_id.slice(0, SHORT_CHANGE_ID);

const feedAgeOf = (row: BannerFeedRow): string =>
  humanizeAgo(tsToMs(row.change.timestamp));

const FEED_BOOKMARKS = 3;

function FeedBookmarks(props: { names: readonly string[] }): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={chipGroup(t)}>
      {props.names.slice(0, FEED_BOOKMARKS).map((name) => (
        <BookmarkChip key={name} name={name} />
      ))}
    </div>
  );
}

function feedColumnsOf(
  rows: readonly BannerFeedRow[],
  t: AdwaitaTheme,
): { id: number; age: number } {
  let idChars = 0;
  let ageChars = 0;
  for (const row of rows) {
    idChars = Math.max(idChars, feedIdOf(row).length);
    ageChars = Math.max(ageChars, feedAgeOf(row).length);
  }
  return {
    id: monoTextWidth(t, idChars, t.type.micro),
    age: monoTextWidth(t, ageChars, t.type.micro),
  };
}

function ChangeFeedRow(props: {
  row: BannerFeedRow;
  node: GraphNode;
  prev: GraphNode | null;
  laneCount: number;
  columns: { id: number; age: number };
  onPick?: () => void;
}): JSX.Element {
  const t = useAdwaita();
  const { change, bookmarks } = props.row;
  const descColor = hasNoDescription(change.description)
    ? mutedText(t)
    : t.color.text.primary;
  return (
    <ListRow
      height={ROW_HEIGHT}
      onClick={props.onPick}
      style={{ paddingLeft: 0, paddingRight: 0 }}
    >
      <RowShell>
        <GraphGutter
          node={props.node}
          prev={props.prev}
          laneCount={props.laneCount}
          selected={false}
        />
        <div
          style={{
            width: props.columns.id,
            flexShrink: 0,
            fontFamily: t.type.fontFamilyMono,
            fontSize: t.type.micro,
            color: mutedText(t),
            whiteSpace: "nowrap",
          }}
        >
          {feedIdOf(props.row)}
        </div>
        {bookmarks.length === 0 ? null : <FeedBookmarks names={bookmarks} />}
        <T size="caption" color={descColor} style={ellipsisFill()}>
          {change.description}
        </T>
        {change.has_conflicts ? (
          <Icon
            name="warning"
            size={MARKER_GLYPH}
            color={t.color.functional.destructive}
            style={{ flexShrink: 0 }}
          />
        ) : null}
        <div
          style={{
            width: props.columns.age,
            flexShrink: 0,
            textAlign: "right",
            fontSize: t.type.micro,
            color: mutedText(t),
            whiteSpace: "nowrap",
            overflow: "hidden",
          }}
        >
          {feedAgeOf(props.row)}
        </div>
      </RowShell>
    </ListRow>
  );
}

function BannerSkeleton(props: { rows: number }): JSX.Element {
  const t = useAdwaita();
  const bar = (width: string, key: string): JSX.Element => (
    <div
      key={key}
      style={{
        width,
        height: ROW_HEIGHT,
        borderRadius: t.radius.sm,
        backgroundColor: t.color.surface.button,
        pointerEvents: "none",
      }}
    />
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: t.space.xs,
        width: "100%",
        flexShrink: 0,
      }}
    >
      {["wide", "wide", "narrow"].slice(0, props.rows).map((width, index) => (
        <div key={index} style={{ width: "100%" }}>
          {bar(width === "narrow" ? "40%" : "70%", `bar-${index}`)}
        </div>
      ))}
    </div>
  );
}

export interface BannerActivitySettings {
  weeks: number;
  sparkline: number;
  revset: string;
}

interface BannerActivityState {
  repo: BannerRepoState;
  weeks: HeatWeek[];
  dayLabels: string[];
  weekly: number[];
  total: number;
}

function useActivityState(
  ctx: BannerContext<BannerActivitySettings>,
): BannerActivityState {
  const repo = useBannerRepo(ctx.cwd, ctx.settings.revset, ctx.active);
  const model = buildActivityModel(repo.changes, {
    weeksShown: ctx.settings.weeks,
  });
  return {
    repo,
    weeks: model.weeks,
    dayLabels: model.dayLabels,
    weekly:
      ctx.settings.sparkline > 0
        ? weeklyBuckets(repo.changes, ctx.settings.sparkline)
        : [],
    total: model.stats.windowTotal,
  };
}

function BannerActivity(props: { state: BannerActivityState }): JSX.Element {
  const t = useAdwaita();
  const state = props.state;
  const weeks = state.weeks.length;
  return (
    <BannerBlock bottom="md" gap={t.space.sm}>
      <BannerSectionTitle
        title="Activity"
        trailing={`${formatCount(state.total)} ${state.total === 1 ? "change" : "changes"} in ${weeks} ${weeks === 1 ? "week" : "weeks"}`}
      />
      {state.weekly.length > 0 ? (
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: t.space.sm,
          }}
        >
          <Sparkline
            values={state.weekly}
            color={t.color.functional.success}
            style={{ pointerEvents: "none" }}
          />
        </div>
      ) : null}
      <ContributionHeatmap weeks={state.weeks} dayLabels={state.dayLabels} />
    </BannerBlock>
  );
}

export const bannerActivityBlock: BannerBlockSurface<
  BannerActivitySettings,
  BannerActivityState
> = {
  id: "activity",
  settings: Type.Object({
    weeks: Type.Optional(Type.Integer({ minimum: 4, default: BANNER_WEEKS })),

    sparkline: Type.Optional(
      Type.Integer({ minimum: 0, maximum: 104, default: 0 }),
    ),
    revset: Type.Optional(Type.String({ default: BANNER_REVSET })),
  }),
  use: (ctx) => useActivityState(ctx),

  content: (state) =>
    state.repo.root === null || state.repo.changes.length === 0 ? null : (
      <BannerActivity state={state} />
    ),
};

export interface BannerChangesSettings {
  count: number;
  revset: string;
}

interface BannerChangesState {
  repo: BannerRepoState;
  rows: BannerFeedRow[];
  columns: { id: number; age: number };
  graph: GraphNode[];
  laneCount: number;
  total: number;
}

function useChangesState(
  ctx: BannerContext<BannerChangesSettings>,
): BannerChangesState {
  const t = useAdwaita();
  const repo = useBannerRepo(ctx.cwd, ctx.settings.revset, ctx.active);
  const rows = bannerFeed(repo.changes, repo.bookmarks, ctx.settings.count);

  const graph = generateGraphData(
    rows.map((row) => ({
      id: row.change.commit_id,
      parents: row.change.parents,
    })),
  );
  return {
    repo,
    rows,
    columns: feedColumnsOf(rows, t),
    graph,
    laneCount: graphLaneCount(graph),
    total: repo.changes.length,
  };
}

function BannerChanges(props: {
  state: BannerChangesState;
  onAsk: (changeId: string) => void;
}): JSX.Element {
  const state = props.state;
  if (state.rows.length === 0)
    return <BannerBlock top="md">{BannerSkeleton({ rows: 3 })}</BannerBlock>;
  const rows: JSX.Element[] = [
    <BannerSectionTitle
      key="title"
      title="Changes"
      trailing={`${formatCount(state.total)} total`}
    />,
  ];
  state.rows.forEach((row, index) => {
    rows.push(
      <ChangeFeedRow
        key={row.change.commit_id}
        row={row}
        node={state.graph[index]}
        prev={index > 0 ? (state.graph[index - 1] ?? null) : null}
        laneCount={state.laneCount}
        columns={state.columns}
        onPick={() => props.onAsk(row.change.change_id)}
      />,
    );
  });
  return (
    <BannerBlock bottom="md" gap={0}>
      {rows}
    </BannerBlock>
  );
}

export const bannerChangesBlock: BannerBlockSurface<
  BannerChangesSettings,
  BannerChangesState
> = {
  id: "changes",
  settings: Type.Object({
    count: Type.Optional(
      Type.Integer({ minimum: 1, default: BANNER_FEED_COUNT }),
    ),
    revset: Type.Optional(Type.String({ default: BANNER_REVSET })),
  }),
  use: (ctx) => useChangesState(ctx),

  content: (state, ctx) =>
    state.repo.root === null ? null : (
      <BannerChanges
        state={state}
        onAsk={(changeId) =>
          ctx.actions.sendInstruction(
            `Tell me about change ${changeId.slice(0, SHORT_CHANGE_ID)}: what it did, and what is left to finish.`,
          )
        }
      />
    ),
};
