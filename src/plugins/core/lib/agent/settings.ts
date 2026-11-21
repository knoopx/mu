import { SettingsManager } from "@earendil-works/pi-coding-agent";

export function agentSettingsManager(
  cwd: string,
  agentDir: string,
): SettingsManager {
  return SettingsManager.create(cwd, agentDir);
}
