# web-fetch — reads a web page and returns its text

`web-fetch` takes a URL and returns the page as text. The tool reads a page the way a browser sees
it, so a page that builds its own content still comes through, and images come back as their alt text.

One line sits above the page text. It states the URL, the length in characters and lines, whether
the tool cut the text short, and whether the text is a reading it stored earlier the same day. The
tool caps a page and that line tells you when it cut, so a partial page is not read as a whole one.
When it cuts, the whole page is written to a file in the temp folder and a line below gives that
path, so the rest of the page is read from there instead of fetched again. Asking for the same page
again the same day returns the stored reading. A page with no text to give says so.

The tool reads `http` and `https` only, and a local file goes through `read`. One page per call,
because this is not a crawler. A site with its own tool, such as a repository or a pull request, goes
through that tool. A page that refuses the request returns an error.
