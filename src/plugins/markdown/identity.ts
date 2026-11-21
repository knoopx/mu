import type { PluginIdentity } from "../core/lib/plugin/manifest";
import { MARKDOWN_ICON } from "./constants";

export const MARKDOWN_IDENTITY: PluginIdentity = {
  title: "Markdown",
  summary: "Draws the document a call wrote as a rendered page in the log.",
  icon: MARKDOWN_ICON,
  category: "surface",
};
