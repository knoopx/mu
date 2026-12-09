// What every test file starts with: the machine's own disk covered by the
// in-memory volume, an environment that points only into it, and a network
// that refuses. A test that wants a folder names one under FAKE_TMP, and a
// test that wants an answer from a reader takes that reader as a seam.
import { mock, beforeEach } from "bun:test";
import * as theRealDisk from "node:fs";
import {
  FAKE_AGENT,
  FAKE_CACHE,
  FAKE_CONFIG,
  FAKE_DATA,
  FAKE_HOME,
  FAKE_STATE,
  FAKE_TMP,
  fakeDiskExports,
  fakeDiskPromises,
} from "./disk";

// The volume is built from the real module, held before the mock covers it, so
// a fake that still has to ask the machine something can.
const volume = fakeDiskExports(theRealDisk) as Record<string, unknown>;
mock.module("node:fs", () => ({ ...volume, default: volume }));
const promises = fakeDiskPromises() as Record<string, unknown>;
mock.module("node:fs/promises", () => ({ ...promises, default: promises }));

// The environment points only into the volume, as the vitest setup pins it,
// and it is pinned again before every test: a test may move it, and the next
// test starts from the same place.
const PINNED: Record<string, string> = {
  HOME: FAKE_HOME,
  USERPROFILE: FAKE_HOME,
  XDG_CONFIG_HOME: FAKE_CONFIG,
  XDG_STATE_HOME: FAKE_STATE,
  XDG_DATA_HOME: FAKE_DATA,
  XDG_CACHE_HOME: FAKE_CACHE,
  TMPDIR: FAKE_TMP,
  PI_CODING_AGENT_DIR: FAKE_AGENT,
};

function pin(): void {
  for (const [name, value] of Object.entries(PINNED))
    process.env[name] = value;
  delete process.env.DBUS_SESSION_BUS_ADDRESS;
  delete process.env.MU_TEST_NETWORK;
}

pin();
beforeEach(pin);

// A test that reaches the network is a test with a missing seam: every reader in
// this app takes its loader as an argument, so name the seam in the test.
globalThis.fetch = (async (input: RequestInfo | URL): Promise<Response> => {
  throw new Error(
    `a test reached the network for ${String(input)} — every reader in this app ` +
      "takes its loader as a seam; hand one in",
  );
}) as typeof fetch;
