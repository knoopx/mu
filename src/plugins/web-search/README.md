# web-search — searches the web and finds news about a subject

`duckduckgo-search` searches the web and answers with ranked titles, URLs, and
snippets. `google-news-search` searches news and answers with headlines, the outlet
that published each, its age, and a link. Read the page you found with `web-fetch`.

Every link goes straight to the page it points at. There are no ads and no sponsored
results. In a news search, `when` sets how far back to look, for example `1d`, `7d`, or
`30d`, and the answer states the window it used. News is ordered by relevance, and each
row carries its publication age, so read the age before calling a headline recent.

Use short keyword queries: names, terms, the text of an error message. `limit` defaults
to 10, with a maximum of 20 for web and 50 for news, and the answer states how many
results were left out. Check an important fact against a primary source; rank one is not
proof.

A news link is the news service's own redirect, which resolves to the article. Only the
headline, the outlet, and the link appear here, so reading an article means a second
call to the publisher. The news feed is English, US region. A search that finds nothing
says so.
