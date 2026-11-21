export const GITHUB_GUIDELINES: readonly string[] = [
  "Use the github-* tools to read GitHub: repository facts, remote files and folders, pull requests, issues, releases, commits and search. Do not run `gh` in bash.",
  'Every repository read names `owner` and `repo`; a name you are unsure of comes from github-search with kind="repositories".',
  "A 404 means the owner, repo, ref, path or number is wrong, not that GitHub is down — re-read the scope in the row's chips before calling again.",
  "An answer can be up to a day old. Pass `refresh` when you need the current state.",
];

export const FILE_OR_FOLDER =
  "github-tree lists a folder and github-file reads one file: a path answered 404 is often the wrong one of those two.";
