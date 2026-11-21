# package-registry — reads an npm or PyPI package for licence and dependencies

The plugin reads npm and PyPI. `npm-search-packages` and `pypi-search-packages` search a registry and
return ranked names with the latest version, the publish date, the publisher, and the description.
`npm-fetch` and `pypi-fetch` read one package and report its latest version, its licence, the runtime
it needs, its dependencies with their version ranges, the recent releases and what each release ships
as, weekly downloads on npm, classifiers on PyPI, and the start of the README.

The registry sets the order in a search, so a high rank means popularity and does not mean the package
is good. Read the record before recommending one.

The tool cuts long lists short, and the answer states what it cut, so a bounded dependency list never
reads as the complete list. The tool refuses a string that is not a valid package name, and gives the
shape that works: `zod` or `@scope/name` for npm, `httpx` for PyPI. The tool refuses a version you ask
for that the registry does not carry, and names the latest version, which is usually what a typo was
aiming at.

Read the record of the latest version when the question is whether to depend on a package now, and ask
for a specific version only when the question is about that version. A requirement with a marker, such
as `; python_version < '3.9'`, applies only in that situation, so read the marker before calling a
dependency unused.

The plugin reads npm and PyPI, and it reads no other registry. The record lists the dependencies a
package declares, and it does not resolve the full dependency graph. PyPI search returns one page, with
no paging. The README in the answer is the opening of the file, and `homepage` or the repository link
is where full documentation lives. Weekly downloads exist on npm. The tool keeps a record briefly, so a
package published in the last few minutes can appear as its previous version.
