import { definePlugin } from "../core/lib/plugin/manifest";
import {
  MarkdownToolRows,
  markdownHasBody,
} from "./components/MarkdownToolRows";
import { MARKDOWN_ICON, MARKDOWN_PLUGIN } from "./constants";
import { documentPreviewOf, isMarkdownTool } from "./lib/view";

export const markdownPlugin = definePlugin(
  MARKDOWN_PLUGIN,
  {
    title: "Markdown",
    summary: "Draws the document a call wrote as a rendered page in the log.",
    icon: MARKDOWN_ICON,
    category: "surface",
  },
  (app) => {
    app.log.rows({
      key: MARKDOWN_PLUGIN,
      owns: isMarkdownTool,
      body: (item) =>
        markdownHasBody(item) ? <MarkdownToolRows item={item} /> : null,
      preview: documentPreviewOf,
    });
  },
);
