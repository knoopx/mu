import { dirname, resolve } from "node:path";
import type { IconName } from "adwaita-gpuix";
import {
  cappedPanelStatusText,
  matchesQuery,
} from "../../core/lib/composer/options";
import type { ComposerPanelRow } from "../../core/components/composer/Composer";
import { displayPath } from "../../core/lib/utils/paths";
import { relativeAge } from "../../core/lib/utils/time";
import { PROJECT_ROWS_CAP } from "../constants";
import type { ProjectFolder } from "../types";

const PROJECT_FIGURES: readonly {
  icon: IconName;
  pick: (project: ProjectFolder) => string;
}[] = [
  { icon: "chat", pick: (project) => String(project.sessions) },
  {
    icon: "history",
    pick: (project) => relativeAge(new Date(project.lastUsedMs)),
  },
];

function filterProjects(
  projects: readonly ProjectFolder[],
  query: string,
): ProjectFolder[] {
  return projects.filter((project) =>
    matchesQuery(query, project.name, displayPath(project.path)),
  );
}

export const isCurrentProject = (path: string, cwd: string): boolean =>
  resolve(path) === resolve(cwd);

export const projectPlace = (path: string): string =>
  displayPath(dirname(path));

export function projectRows(
  projects: readonly ProjectFolder[],
  query: string,
  cwd: string,
): ComposerPanelRow[] {
  return filterProjects(projects, query)
    .slice(0, PROJECT_ROWS_CAP)
    .map((project) => ({
      kind: "option" as const,
      key: project.path,
      label: project.name,
      place: projectPlace(project.path),
      figures: PROJECT_FIGURES.map((figure) => ({
        icon: figure.icon,
        text: figure.pick(project),
      })),
      picked: isCurrentProject(project.path, cwd),
    }));
}

export function projectStatusText(
  total: number,
  query: string,
  visible: number,
): string {
  return cappedPanelStatusText(
    "projects",
    total,
    visible,
    query,
    PROJECT_ROWS_CAP,
    "on this machine",
  );
}

export function projectsEmptyText(query: string): string {
  return query.trim().length === 0
    ? "No project has a session yet"
    : "No project matches";
}
