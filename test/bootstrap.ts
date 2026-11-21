import { fakeDisk } from "../test/disk";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch = fakeDisk.folder("mu-test-scratch");

const SCRATCH_DIRS = [
  "config",
  "state",
  "cache",
  "pi/agent",
  "pi/agent/sessions",
] as const;

for (const dir of SCRATCH_DIRS)
  mkdirSync(join(scratch, dir), { recursive: true });

process.env.XDG_CONFIG_HOME = join(scratch, "config");
process.env.XDG_STATE_HOME = join(scratch, "state");
process.env.XDG_CACHE_HOME = join(scratch, "cache");
process.env.PI_CODING_AGENT_DIR = join(scratch, "pi", "agent");

delete process.env.DBUS_SESSION_BUS_ADDRESS;

const reachable = globalThis.fetch;

globalThis.fetch = (async (
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> => {
  if (process.env.MU_TEST_NETWORK === "1") return reachable(input, init);
  throw new Error(
    `a test reached the network for ${String(input)} — every reader in this app ` +
      "takes its loader as a seam; hand one in",
  );
}) as typeof fetch;
