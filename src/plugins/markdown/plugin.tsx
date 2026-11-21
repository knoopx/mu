import { definePlugin } from "../core/lib/plugin/manifest";
import { MARKDOWN_IDENTITY } from "./identity";
import {
  MarkdownToolRows,
  markdownHasBody,
} from "./components/MarkdownToolRows";
import { MARKDOWN_PLUGIN } from "./constants";
import { documentPreviewOf, isMarkdownTool } from "./lib/view";

export const markdownPlugin = definePlugin(
  MARKDOWN_PLUGIN,
  MARKDOWN_IDENTITY,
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
