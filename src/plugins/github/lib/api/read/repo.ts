import { answered, bodyOf, fieldList } from "../../call";
import { MAX_BODY_CHARS } from "../../../constants";
import { costsOf, needRepo, optionsOf, refusedBy, repoPath } from "./gate";
import type { GithubReadInput } from "./gate";
import type { GithubCall } from "../../../types";
import { apiGet } from "../client";
import {
  dateOf,
  flagOf,
  licenseOf,
  numberOf,
  recordOf,
  sizeOf,
  stringOf,
  urlOf,
} from "../record";

export async function readRepo(input: GithubReadInput): Promise<GithubCall> {
  const { blank, answer } = needRepo(input, "repo");
  if (answer !== null) return answer;

  const reply = await apiGet(
    repoPath(input.owner, input.repo),
    optionsOf(input),
  );
  const stop = refusedBy(reply, blank);
  if (stop !== null) return stop;

  const record = recordOf(reply.json);
  const description = bodyOf(stringOf(record["description"]), MAX_BODY_CHARS);

  const state = flagOf(record["archived"])
    ? "archived"
    : flagOf(record["disabled"])
      ? "disabled"
      : "";

  return answered(blank, "ok", "", {
    ...costsOf(reply),
    body: description.body,
    bodyOmitted: description.omitted,
    fields: fieldList([
      ["stars", String(numberOf(record["stargazers_count"]))],
      ["forks", String(numberOf(record["forks_count"]))],
      ["language", stringOf(record["language"])],
      ["license", licenseOf(record["license"])],
      ["state", state],
      ["branch", stringOf(record["default_branch"])],
      ["open issues", String(numberOf(record["open_issues_count"]))],
      ["size", sizeOf(numberOf(record["size"]) * 1024)],
      ["pushed", dateOf(record["pushed_at"])],
      ["url", urlOf(record)],
    ]),
  });
}
