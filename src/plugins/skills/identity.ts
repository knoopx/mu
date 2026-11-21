import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { SKILLS_ICON, SKILLS_LABEL } from "./constants";

export const SKILLS_IDENTITY: PluginIdentity = {
  title: SKILLS_LABEL,
  summary: "Shows the skills this build carries, and flags the stale ones.",
  icon: SKILLS_ICON,
  category: "agent",
};
