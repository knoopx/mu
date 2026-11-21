// What a refactor call answers with. `status` says what happened to the files:
// a write, a look-ahead that wrote nothing, a scan that found nothing to do,
// or a refusal that changed nothing.

export type RefactorStatus = "written" | "preview" | "nothing" | "refused";

export interface RefactorFileRow {
  file: string;
  sites: number;
  note: string;
}

export interface RefactorNoteRow {
  file: string;
  at: number;
  why: string;
}

export interface RefactorSkippedRow {
  file: string;
  why: string;
}

export interface RefactorFigures {
  status: RefactorStatus;
  error: string;

  paths: string[];

  files: number;
  sites: number;

  rows: RefactorFileRow[];
  notes: RefactorNoteRow[];
  skipped: RefactorSkippedRow[];

  scanned: number;
  omitted: number;
  truncated: boolean;

  elapsed_ms: number;
}

export interface RenameDetails extends RefactorFigures {
  name: string;
  to: string;

  declared_in: string;
  declared_at: number;
  declared_kind: string;

  scope: string;
  members: boolean;
  preview: boolean;
}

export interface ExtractDetails extends RefactorFigures {
  name: string;
  declared_in: string;
  declared_at: number;
  declared_kind: string;

  into: string;

  carries: string[];
  members: boolean;
  preview: boolean;
}

export interface DropImportsDetails extends RefactorFigures {
  scope: string;
  bindings: number;
  preview: boolean;
}

export interface FixImportsDetails extends RefactorFigures {
  scope: string;
  specifiers: number;
  preview: boolean;
}
