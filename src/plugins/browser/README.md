# browser — drives the browser the human is looking at

`web-fetch` reads a page as a stranger sees it. A page behind a login, or one that draws itself
with script, answers it with nothing, and the answer looks like an empty page rather than a locked
door. This plugin reads and drives the browser that is really open on this machine: its windows,
its tabs, its saved pages. It speaks to the browser through the `bruvtab` command and its browser
extension, and it reads the browser's own `places.sqlite` for saved and visited pages, so those two
reads work while the browser is closed.

`browser-tabs` lists the open tabs and gives each one the id that names it, such as `a.1.3`,
together with its title, its URL and whether it makes noise. That id is what every other tool here
takes, so list first. An empty list means the browser is not open with its extension connected, and
the answer says that instead of pretending the browser has no tabs.

`browser-open` puts URLs in new tabs, and `browser-navigate` sends one open tab to a new address
instead of stacking a tab beside it. `browser-close` closes the tabs named by id, or the sweep the
task asked for: every audible tab with `playing`, every muted tab with `muted`. These three change
the browser, so they answer with what they changed, and they are the only tools here that do.

`browser-text` reads what a tab shows as text, and `browser-html` reads the markup the page ended
up with after its scripts ran. Both cut each tab at `max_chars` and say so, and both stop at ten
tabs, because reading every open window is rarely what a question asked for. `browser-eval` runs one
JavaScript expression inside a tab and answers with its value, which is how state that exists only
in the running page — an input's value, the hrefs a list really holds, something in storage — gets
read. `browser-screenshot` writes a PNG of the visible tab into the working folder, for the things
no text read carries: a chart, a canvas, a broken layout.

`browser-bookmarks` searches the pages the human saved and `browser-history` the pages they only
visited, both newest or most-recent-first, both with the database they came from named in the
answer. The match is a word inside a title or a URL, and an empty bookmark query lists the newest
saves. Both reads open the database read-only and never write to it.

A page already open is cheaper to read here than to fetch again, and it is the only way to read what
that browser's session can see. Everything else — a public page you only want the text of — still
belongs to `web-fetch`.
