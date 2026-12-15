# Changelog

Versions follow [semver](https://semver.org). The data in a project's `.canvas/` has its own format number (`FORMAT` in
`server/migrate.ts`, recorded in every data file). **A change to the data format that older versions cannot read is a major
release**; the tool upgrades older projects itself (keeping a backup) and refuses to write to a project written by a newer
one.

## 1.4.2 (2026-12-15)

Same data format as 1.0.0 (v1): projects open in either version.

### Fixed
- A diagram page opened straight from its link could stay blank. `canvas` served the page through Vite's dev server, which
  lets the browser cache its dependency files for a year under a hash that is the same for every install; after another
  canvas had run on the same port the browser loaded stale files that point at ones that no longer exist. `canvas` now
  serves the built `dist/`; `--dev` (what `npm start` and `npm run dev` use) keeps the Vite dev server. `--prod` is still
  accepted. If a page is blank with an older version, a hard reload (Cmd+Shift+R) clears it.
- **New workspace** no longer defaults to the folder of the workspace canvas was started in when that workspace is a
  project itself (set up with `canvas init`): the new workspace was made inside it and listed as one of its projects. The
  default is now the folder next to it.

### Changed
- **+ New project** in a workspace set up at its folder's root (`canvas init`) makes the project in the folder's `canvas/`
  subfolder (created with the first one), as workspaces made with **New workspace** already did, so the folder gets one new
  entry. Projects made before stay where they are.

## 1.4.1 (2026-12-15)

Same data format as 1.0.0 (v1): projects open in either version. An older version ignores the new `.canvas/projects.json`
and searches the subfolders as before.

### Fixed
- A project's own projects are listed in its `.canvas/projects.json` (written by **+ New project**, **Add existing folder**
  and `canvas init`). **Remove** takes a project out of that list, so it no longer comes back the next time `canvas` starts
  in the project that holds it. A project without the list is searched as before until the first such change.
- `canvas start` starts the canvas (it is `canvas`) instead of failing on a folder named `start`; `canvas <dir>` with a
  folder that does not exist says so instead of crashing with a stack trace.

## 1.4.0 (2026-12-15)

Same data format as 1.0.0 (v1): projects open in either version.

### Changed
- **New workspace** sets up the workspace in the chosen folder's `canvas/` subfolder (its `.canvas/`, `.mcp.json` and
  `CLAUDE.md`), and **+ New project** in it puts projects there too, so a repo gets one new folder. The workspace is named
  after the folder, not `canvas`. Workspaces made before keep their layout; nothing is moved.
- `canvas` in a folder whose workspace is in `canvas/` serves it and its projects (the projects found below a folder now
  bring their subprojects). **Add existing folder** with such a folder adds its `canvas/`. The list page's default location
  for a new workspace is the folder next to it, not inside it.

## 1.3.0 (2026-12-15)

Same data format as 1.0.0 (v1): projects open in either version.

### Added
- `canvas stop [dir] [--port N]`: stops the canvas running on the port (`--port`, else the one in the project's
  `.mcp.json`, else 8787) and waits until the port is free. Behind it, `POST /api/stop`, which only answers requests from
  this machine (like the rest of `/api/`).

## 1.2.0 (2026-12-15)

Same data format as 1.0.0 (v1): projects open in either version.

### Added
- Workspaces: several projects in one repo, each in its own subfolder with its own `.canvas/` (diagrams, context, notes,
  history, agent panel, readable copy). `canvas` in a folder without `.canvas/` serves every project below it (up to 3
  levels; hidden folders, `node_modules` and a project's own subfolders are skipped) instead of exiting. Handing the
  folder to a canvas that is already running adds all of them.
- A project can be a workspace for projects in its own subfolders. `canvas` in it serves them too (subfolders set up with
  `canvas init`; a bare `.canvas/`, such as a test fixture, is left alone).
- The list page is now **Workspaces**: one section per workspace, with its own diagrams and its projects as cards.
  **+ New project** in a section creates a project in that workspace's folder and stays on the page; **New workspace**
  creates a folder anywhere (the full path is shown before Create). Both set it up like `canvas init` (`.canvas/`,
  `.mcp.json`, the `CLAUDE.md` section, the registry). A new look for the page.
- `canvas check` at a workspace root checks every project and names the one that is behind.
- `canvas upgrade`: installs the newest version (or `--to X.Y.Z`) with `npm i -g` and runs its `canvas init --update` in the
  project, the workspace's projects, or every registered one (`--all`). Asks before a major version; `--check` only reports.
  It names a canvas that is still running on the old version instead of stopping it.

### Changed
- `canvas` in a folder without `.canvas/` serves the projects below it instead of exiting with an error, and `canvas` in a
  project also serves its subprojects (see Workspaces).

## 1.1.0 (2026-12-14)

Same data format as 1.0.0 (v1): projects open in either version.

### Added
- MCP tools for the Context tab: `set_context` (legend, arrow conventions, what stays uncoloured, style, about, rules; only
  the fields given change), `add_legend_color` (one colour) and `suggest_legend` (the colours and arrow styles on the
  canvas set against the legend, ending with a `set_context` call to fill in). `get_context` takes `json: true`.
- Two legend fields in the Context tab: **Arrows** (`style.arrowLegend`, e.g. "solid = write, dashed = read") and **Left
  uncoloured** (`style.uncoloured`). Older versions ignore them; no data migration.
- A readable copy of every diagram in `docs/claudraw-diagrams/`: per diagram a Markdown file (boxes nested as drawn, arrows,
  colours with their meaning, notes) and an `.excalidraw.svg` with the scene embedded (GitHub shows it, Excalidraw opens it
  again), plus a README index. Rewritten on every change; the picture is drawn by an open canvas page. It only replaces or
  deletes its own files (`.canvas/mirror.json`); `"mirror"` in `.canvas/canvas.config.json` moves it or turns it off.
  `canvas check` exits 1 while the copy is behind. New file `.canvas/mirror.json`, ignored by older versions; no migration.

### Changed
- A collapsible left sidebar with the project and diagram switcher (project avatars, the Claudraw logo, a new-diagram
  row); drag its right edge to resize it (200-480px, remembered, double-click resets). The toggle has a label and sits
  above the zoom and undo controls.
- The animations editor is a mode of the sidebar: an empty state, one card per step (named by its boxes, arrows left out,
  captions wrapped, renamed on demand) and a primary, sticky Present button.

### Fixed
- An edit of `context.json` or `rules.json` made while the server runs (an editor, a script) was overwritten by the copy in
  memory without a word. The server now follows both files and takes the edit; what it cannot use (an unknown field, a
  colour outside the palette, invalid JSON) is listed in the Context tab and by `get_context`. The open Context tab
  reloads when the context changes.
- Legend colours given as the hex of a palette colour, or a name in another case ("Blue"), are kept instead of dropped.

## 1.0.0

First public release: installable with `npm i -g git+https://github.com/andreivasilache/claudraw.git#v1.0.0`.

### Added
- `canvas init [dir]` sets up a project (`.canvas/`, the `canvas` entry in `.mcp.json`, a marked section in `CLAUDE.md`,
  the registry); `canvas init --update` refreshes only that section and the canvas fields of `.mcp.json`.
- `canvas --version`, and the installed version (plus a newer tag, when the repo has one) on the project list.
- Versioned data format (**format v1**): every file in `.canvas/` carries a version. Projects from before (format 0) are
  upgraded on first open, with a copy of the old files in `.canvas/.backup-0/`. See the README.
- The working rules for Claude (selection scope, notes, how to draw) are the MCP server's instructions and `read_guide`
  (topic `workflow`), so projects only carry a short, tool-managed `CLAUDE.md` section.
- MIT license, third-party notices, `SECURITY.md`, `CONTRIBUTING.md`, `ROADMAP.md`.

### Changed
- `canvas` serves only the project of the current folder (or `canvas <dir>`); the registry in
  `~/.config/canvas/projects.json` remembers the others, and `canvas --all` shows all of them. In a folder without `.canvas/`,
  `canvas` asks for `canvas init`. No project is adopted automatically: add one with `canvas <dir>`, `canvas init`, or from
  the list page.
- When canvas already runs on the port, a new `canvas` adds its project to that server and exits instead of failing with
  `EADDRINUSE`. A port held by something else gets a clear message.
- `vite`, `@vitejs/plugin-react` and `tsx` are runtime dependencies. `dist/` and `public/fonts/` are committed, so nothing
  has to be built on install.
