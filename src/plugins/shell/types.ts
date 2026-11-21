/** One command line this folder has run through the shell mode. */
export interface ShellRun {
  command: string;

  /** When the line was run, in epoch milliseconds. */
  ts: number;
}

export interface ShellPanelState {
  /** The lines this folder has run, newest first. */
  runs: readonly ShellRun[];

  /** Runs one line: it goes to the session, and the band steps aside for the log. */
  run(command: string): void;

  drop(command: string): string;
}
