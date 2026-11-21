export type TestVerdict = "passed" | "failed";

export interface TestCase {
  name: string;
  status: TestVerdict;

  error: string;
}

export interface TestFile {
  name: string;

  total: number;

  failed: number;

  tests: TestCase[];
}

export interface RunTally {
  passed: number;
  failed: number;
  skipped: number;
  suites: number;
  duration: string;

  suitesFailed: number;

  declared: number | null;
}

export interface TestRun {
  id: string;

  tally: RunTally;
  suites: TestFile[];

  consumed: number;

  stated: boolean;
}

export interface TestProvider {
  id: string;

  tell: RegExp;

  evidence: readonly string[];

  read(lines: readonly string[]): TestRun | null;
}
