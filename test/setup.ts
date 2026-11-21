// What every test file starts with: an in-memory disk, an environment that
// points only into it, and no network.
import { beforeEach, vi } from "vitest";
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

vi.mock("node:fs", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs")>();
  const volume = fakeDiskExports(real) as Record<string, unknown>;
  return { ...volume, default: volume };
});

vi.mock("node:fs/promises", () => {
  const promises = fakeDiskPromises() as Record<string, unknown>;
  return { ...promises, default: promises };
});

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
  for (const [name, value] of Object.entries(PINNED)) process.env[name] = value;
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
