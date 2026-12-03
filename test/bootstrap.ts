// What every test file starts with: the machine's own disk covered by the
// in-memory volume, and a network that refuses. Nothing about the environment is
// rewritten — a test that wants a folder names one under FAKE_TMP, and a test
// that wants an answer from a reader takes that reader as a seam.
import { mock } from "bun:test";
import * as theRealDisk from "node:fs";
import { fakeDiskExports, fakeDiskPromises } from "./disk";

// The volume is built from the real module, held before the mock covers it, so
// a fake that still has to ask the machine something can.
const volume = fakeDiskExports(theRealDisk) as Record<string, unknown>;
mock.module("node:fs", () => ({ ...volume, default: volume }));
const promises = fakeDiskPromises() as Record<string, unknown>;
mock.module("node:fs/promises", () => ({ ...promises, default: promises }));

// A test that reaches the network is a test with a missing seam: every reader in
// this app takes its loader as an argument, so name the seam in the test.
globalThis.fetch = (async (input: RequestInfo | URL): Promise<Response> => {
  throw new Error(
    `a test reached the network for ${String(input)} — every reader in this app ` +
      "takes its loader as a seam; hand one in",
  );
}) as typeof fetch;
