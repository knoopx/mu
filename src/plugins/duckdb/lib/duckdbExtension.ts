import type {
  ExtensionAPI,
  ExtensionFactory,
} from "@earendil-works/pi-coding-agent";

import { endSession } from "./engine";

// The database itself is a session resource, so it ends with the session. The
// pane needs nothing: its grid was always read off the log, and a new
// conversation brings a new log.
function end(): void {
  endSession();
}

export const duckdbExtension: ExtensionFactory = (pi: ExtensionAPI) => {
  pi.on("session_start", () => {
    end();
  });

  pi.on("session_shutdown", () => {
    end();
  });
};
