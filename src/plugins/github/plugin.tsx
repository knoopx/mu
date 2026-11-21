import { definePlugin } from "../core/lib/plugin/manifest";
import { GITHUB_IDENTITY } from "./identity";
import { githubCommitCommand } from "./tools/githubCommit";
import { githubFileCommand } from "./tools/githubFile";
import { githubIssueCommand } from "./tools/githubIssue";
import { githubPrCommand } from "./tools/githubPr";
import { githubReleaseCommand } from "./tools/githubRelease";
import { githubRepoCommand } from "./tools/githubRepo";
import { githubSearchCommand } from "./tools/githubSearch";
import { githubTreeCommand } from "./tools/githubTree";
import { githubUserCommand } from "./tools/githubUser";
import {
  GithubToolRows,
  githubHasBody,
  isGithubCommand,
} from "./components/GithubToolRows";
import { githubChipsOf, githubToolPreviewOf } from "./lib/toolView";

export const githubPlugin = definePlugin("github", GITHUB_IDENTITY, (app) => {
  app.commands.register(
    githubRepoCommand,
    githubFileCommand,
    githubTreeCommand,
    githubPrCommand,
    githubIssueCommand,
    githubReleaseCommand,
    githubCommitCommand,
    githubSearchCommand,
    githubUserCommand,
  );

  app.log.rows({
    key: "github",
    owns: isGithubCommand,

    body: (item) =>
      githubHasBody(item) ? <GithubToolRows item={item} /> : null,

    frame: "page",
    preview: githubToolPreviewOf,

    chips: githubChipsOf,
  });
});
