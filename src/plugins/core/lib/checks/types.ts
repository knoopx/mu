export interface WrittenCall {
  toolName: string;

  input: Record<string, unknown>;

  details: unknown;
}

export interface CheckRun {
  code: number;

  text: string;

  timedOut: boolean;

  missing: boolean;

  command: string;
}

export type Checker = (
  binary: string,
  args: readonly string[],
  cwd: string,
  timeoutMs: number,
) => Promise<CheckRun>;

export interface Formatter {
  id: string;

  handles(path: string): boolean;

  format(files: readonly string[], cwd: string, run: Checker): Promise<void>;
}

export interface Linter {
  id: string;

  handles(path: string): boolean;

  lint(
    files: readonly string[],
    cwd: string,
    run: Checker,
  ): Promise<string | null>;
}

export interface CheckSources {
  formatters: readonly Formatter[];

  linters: readonly Linter[];
}
