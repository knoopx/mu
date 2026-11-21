# github — reads a repository, its files, pull requests, issues and commits

The plugin reads GitHub repositories that are not the folder the window is open in.
`github-repo` gives a repository's description, stars, forks, language, licence,
visibility, open issues, size, last push, and default branch. `github-tree` lists a
folder. `github-file` reads one file's text at a branch, tag, or commit. `github-pr`
reads a pull request, its state, and its changed files. `github-issue` reads an issue and
its comments. `github-release` reads one release's notes, or lists the recent releases.
`github-commit` reads a commit and the files it moved. `github-search` searches
repositories, code, issues, commits, and users. `github-user` reads a profile. Nothing
writes: the plugin adds no comment, merges nothing, closes nothing, and pushes nothing.

Code and commit search need a signed-in GitHub account. The plugin uses the account the
`gh` command already holds, so a machine signed in with `gh auth login` needs no setup
here. When there is no account, those two searches report that they are unavailable.

An answer can be up to a day old, which keeps a research session inside GitHub's rate
limit. Pass `refresh` when you need the current state. A 404 means the owner, repository,
ref, path, or number is wrong, so check the scope before calling again.

Start with `github-repo`, because its default branch, star count, and licence decide
whether the rest of the reads are worth making. Walk a project from its root with
`github-tree`, then read the file you picked with `github-file`. Read a pull request
before trusting a claim about an upstream change, because its state line says whether it
landed and `files` says what it touched. Read a search hit before quoting a project,
because a hit is a pointer.

Every list is capped, and the answer counts what was left out. The tool names are used by
guardrail rules, so they do not change.
