export interface ProjectFolder {
  path: string;

  name: string;

  sessions: number;

  lastUsedMs: number;
}

export interface ProjectsPanelApi {
  projects: ProjectFolder[];

  loading: boolean;
  error: string | null;
}

export type ProjectWindowResult =
  | { ok: true; cwd: string }
  | { ok: false; error: string };
