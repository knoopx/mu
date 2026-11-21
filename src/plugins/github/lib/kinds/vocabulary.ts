import type { GithubKind } from "../../types";
import { commitWords } from "./commit";
import { fileWords } from "./file";
import { issueWords } from "./issue";
import { prWords } from "./pr";
import { releaseWords } from "./release";
import { repoWords } from "./repo";
import { searchWords } from "./search";
import { treeWords } from "./tree";
import { userWords } from "./user";
import type { GithubKindWords } from "./contract";

const WORDS_OF_KIND: ReadonlyMap<GithubKind, GithubKindWords> = new Map([
  ["repo", repoWords],
  ["file", fileWords],
  ["tree", treeWords],
  ["pr", prWords],
  ["issue", issueWords],
  ["release", releaseWords],
  ["releases", releaseWords],
  ["commit", commitWords],
  ["search", searchWords],
  ["user", userWords],
]);

export const wordsOf = (kind: GithubKind): GithubKindWords =>
  WORDS_OF_KIND.get(kind) ?? repoWords;
