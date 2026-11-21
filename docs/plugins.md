# Plugin folders

mu carries its plugins in two places: the plugins written into this tree, and
the plugin folders it finds on disk. A folder is a plugin in the same sense as a
built-in one — it registers tools, panels, log rows, memory pages and extensions
through the same api — and the plugins panel lists both, switching either one off
the same way.

## Where mu looks

| folder | whose it is |
| --- | --- |
| `~/.config/mu/plugins/<name>/` | yours, for every project |
| `<project>/.mu/plugins/<name>/` | this repository's, carried with it |

`XDG_CONFIG_HOME` moves the first. A name found in the project's folder answers
for the same name found beside the settings, and either stands in front of a
built-in plugin of that name.

## What a folder holds

```
wordcount/
  plugin.json   who the plugin is
  plugin.ts     the code that answers to it
```

`plugin.json` states the identity, and the panel reads it without importing a
line of the plugin's code — which is how a plugin can be listed, and switched
off, before its module is fetched at all:

```json
{
  "name": "wordcount",
  "title": "Word count",
  "summary": "Counts the words of a file and states the count in the log.",
  "icon": "text",
  "category": "project",
  "main": "plugin.ts"
}
```

- `name` — lower-case letters, digits, dots, underscores and dashes, and the
  same as the folder's name. It is the name `mu`'s own plugin switch keeps, so
  two plugins never take one name.
- `title`, `summary` — the row in the plugins panel. One line, at most 72
  characters, and it does not open by restating the plugin's own name.
- `icon` — a glyph from the icon set, the same word a built-in plugin names.
- `category` — one of `core`, `agent`, `project`, `surface`, `safety`, `session`.
- `main` — the module to run. Left out, mu takes the first of `plugin.ts`,
  `plugin.tsx`, `index.ts`, `index.js` that stands in the folder.

The module answers with a default export of `{ name, setup(app) }`. `name` is
repeated so a folder whose module drifted from its manifest is refused rather
than loaded under the wrong name, and `setup` is handed the same api a plugin
written inside mu is handed: `app.tools`, `app.log`, `app.lenses`, `app.testing`,
`app.checks`, `app.composer`, `app.banner`, `app.memory`, `app.extensions`.

[`docs/plugin-folders/wordcount/`](plugin-folders/wordcount) is a whole example,
and a test takes it through the roster and the plugin host so the example cannot
rot.

## What a folder may import

A discovered plugin imports nothing from mu: the api object is the whole door. It
may use node's own modules, and relative files beside itself. A bare package
name — `typebox`, say — resolves from the plugin folder's own `node_modules`, so
`npm i typebox` inside the folder works, in a development run and in a compiled
one. A tool's `parameters` may be plain JSON Schema instead, which needs nothing
installed.

## Switching a plugin off

The plugins panel writes the name into `~/.local/state/mu/plugins.json`. A
switched-off plugin is never fetched and never evaluated: its tools are not
built, its panels are not drawn, its dependencies are not read. In a compiled mu
its bytes still ride inside the binary, but nothing of them runs. Restart mu for
the switch to take.

## When a folder is refused

A folder without a `plugin.json`, with an identity the panel could not draw, with
a module that answers to another name, or with a module that will not load, is
left out and the window starts without it. The plugins panel's status line counts
what was refused and, for one folder, gives the reason.
