import type { JSX } from "react";
import type { StyleDesc } from "@gpuix/react";
import { useAdwaita } from "adwaita-gpuix";
import {
  TranscriptRow,
  transcriptRowGap,
  withRowSpacers,
} from "../../src/plugins/core/screens/Chat";
import {
  ProjectSourceProvider,
  type ProjectSource,
} from "../../src/plugins/core/components/ProjectSource";
import {
  RepoSourceProvider,
  type RepoSource,
} from "../../src/plugins/vcs/components/RepoSource";
import { PAGE_INSET } from "../../src/plugins/core/lib/ui/transcriptLayout";
import { paneFill } from "../../src/plugins/core/lib/ui/theme";
import type { TranscriptItem } from "../../src/plugins/core/lib/agent/transcriptState";
import type { TurnStats } from "../../src/plugins/core/lib/agent/turnStats";
import type { TestElement } from "@gpuix/native/testing";
import { stage, type Screen, type StageOptions } from "../harness";
import { STAGE_SOURCE } from "../fixtures/stage";
import { STAGE_REPO } from "../fixtures/repo";

function logColumn(gap: number): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 0,
    gap,
  };
}

export interface LogScene {
  items: readonly TranscriptItem[];

  stats?: ReadonlyMap<string, TurnStats>;

  project?: ProjectSource;

  repo?: RepoSource;
}

export function LogSceneView(scene: LogScene): JSX.Element {
  const t = useAdwaita();

  const rows = withRowSpacers(
    scene.items.map(
      (item): JSX.Element => (
        <TranscriptRow
          key={item.id}
          item={item}
          stats={scene.stats?.get(item.id)}
        />
      ),
    ),
    transcriptRowGap(t),
  );
  const body = <div style={logColumn(0)}>{rows}</div>;
  const wrapped =
    scene.project === undefined && scene.repo === undefined ? (
      body
    ) : scene.repo === undefined ? (
      <ProjectSourceProvider source={scene.project ?? STAGE_SOURCE}>
        {body}
      </ProjectSourceProvider>
    ) : (
      <ProjectSourceProvider source={scene.project ?? STAGE_SOURCE}>
        <RepoSourceProvider source={scene.repo ?? STAGE_REPO}>
          {body}
        </RepoSourceProvider>
      </ProjectSourceProvider>
    );
  return (
    <div
      style={{ backgroundColor: paneFill(t), width: "100%", height: "100%" }}
    >
      {wrapped}
    </div>
  );
}

export const logScene = async (
  scene: LogScene,
  options: StageOptions = {},
): Promise<Screen> => stage(<LogSceneView {...scene} />, options);

export const logRow = async (
  item: TranscriptItem,
  options: StageOptions = {},
): Promise<Screen> =>
  logScene({ items: [item], project: STAGE_SOURCE, repo: STAGE_REPO }, options);

export const INSET = PAGE_INSET;

export const ink = (screen: Screen) => screen.inkOf("");

export const inkLeftOfColumn = (screen: Screen) =>
  ink(screen).filter((entry) => entry.x < INSET);

export const textColumn = (screen: Screen): number =>
  Math.min(...ink(screen).map((entry) => entry.x));

export interface Plate {
  element: TestElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const plates = (screen: Screen): Plate[] =>
  screen
    .every("div")
    .filter(
      (element) =>
        element.style.borderRadius !== undefined &&
        typeof element.style.backgroundColor === "string" &&
        element.style.backgroundColor !== "transparent",
    )
    .map((element) => {
      const bounds = screen.boundsOf(element);
      return {
        element,
        x: bounds?.x ?? Number.NaN,
        y: bounds?.y ?? Number.NaN,
        width: bounds?.width ?? Number.NaN,
        height: bounds?.height ?? Number.NaN,
      };
    });

export const platesAround = (screen: Screen, needle: string): Plate[] => {
  const painted = new Map(
    plates(screen).map((plate) => [plate.element.id, plate]),
  );
  const around: Plate[] = [];
  for (let id = screen.ink(needle).element.parentId; id !== null; ) {
    const element = screen.renderer.getElement(id);
    if (element === undefined) break;
    const plate = painted.get(element.id);
    if (plate !== undefined) around.push(plate);
    id = element.parentId;
  }
  return around;
};
