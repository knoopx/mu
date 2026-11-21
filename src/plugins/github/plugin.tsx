import { definePlugin } from "../core/lib/plugin/manifest";
import { githubCommitTool } from "./tools/githubCommit";
import { githubFileTool } from "./tools/githubFile";
import { githubIssueTool } from "./tools/githubIssue";
import { githubPrTool } from "./tools/githubPr";
import { githubReleaseTool } from "./tools/githubRelease";
import { githubRepoTool } from "./tools/githubRepo";
import { githubSearchTool } from "./tools/githubSearch";
import { githubTreeTool } from "./tools/githubTree";
import { githubUserTool } from "./tools/githubUser";
import {
  GithubToolRows,
  githubHasBody,
  isGithubTool,
} from "./components/GithubToolRows";
import { githubChipsOf, githubToolPreviewOf } from "./lib/toolView";

export const githubPlugin = definePlugin(
  "github",
  {
    title: "GitHub",
    summary:
      "Reads a repository, its files, pull requests, issues and commits.",
    icon: "hub",
    category: "project",
  },
  (app) => {
    app.tools.register(
      githubRepoTool,
      githubFileTool,
      githubTreeTool,
      githubPrTool,
      githubIssueTool,
      githubReleaseTool,
      githubCommitTool,
      githubSearchTool,
      githubUserTool,
    );

    app.log.rows({
      key: "github",
      owns: isGithubTool,

      body: (item) =>
        githubHasBody(item) ? <GithubToolRows item={item} /> : null,

      frame: "page",
      preview: githubToolPreviewOf,

      chips: githubChipsOf,
    });
  },
);
