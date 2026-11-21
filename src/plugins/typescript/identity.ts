import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { TYPESCRIPT_ICON } from "./constants";

export const TYPESCRIPT_IDENTITY: PluginIdentity = {
  title: "TypeScript",
  summary: "Formats files and checks the project's types after each write.",
  icon: TYPESCRIPT_ICON,
  category: "project",
};
