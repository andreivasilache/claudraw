<div align="center">

<img src="docs/images/logo.svg" alt="claudraw logo" width="128" height="128">

# claudraw

### Talk to your diagrams.

**An Excalidraw canvas with Claude Code built in.** Describe what you want, and Claude draws it as real, editable shapes,
checks its own layout, and keeps everything as plain files in your repo.

**Two ways in, thirty seconds each:**
**inside your project**, where Claude can read your code and diagram the system you actually have, or
**in an empty folder**, as a private AI whiteboard with no codebase at all.

```sh
mkdir my-diagrams && cd my-diagrams && npm init -y             # Node 20+
npm i git+https://github.com/andreivasilache/claudraw.git
npx claudraw init && npx claudraw
```

Then open http://127.0.0.1:8787 and start talking. For an existing project, see [Quick start](#quick-start-pick-your-way-in).

![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-339933)
![Tested on macOS](https://img.shields.io/badge/tested%20on-macOS-lightgrey)
![MCP server](https://img.shields.io/badge/MCP-50%2B%20tools-8A2BE2)

</div>

![claudraw: the canvas on the left, Claude Code on the right, a flowchart drawn from one prompt](docs/images/signup-flow.png)

> The prompt behind that picture, typed into the side panel: *"In a new diagram named "Sign-up flow", draw a flowchart top to
> bottom: User opens the sign-up page → Enters email and password → Valid? (no: show an error and go back to entering
> details; yes: continue) → Send confirmation email → Email confirmed? (no: remind after 24 hours; yes: continue) → Account
> created. Use diamonds for the two decisions."* About 20 seconds, 8 tool calls, no clicking.

## Why you will like it

- **Diagrams in the time it takes to describe them.** Architecture, flows, timelines, sequences, mind maps, kanban boards,
  charts, even free-form drawings. Say what you mean in plain words.
- **It picks the right kind of diagram.** A built-in recommender reads your text and chooses between a timeline, a flow,
  an architecture, columns, a table, a tree and more, so a schedule does not end up as a tangle of arrows.
- **It checks its own work.** After drawing, Claude runs a layout check (overlaps, text that does not fit, arrows crossing
  boxes), fixes what it finds, takes a screenshot and looks at it. You see that happen in the terminal.
- **You stay in control.** It is a real Excalidraw canvas: grab the pen, move a box, restyle it. Select a few boxes and Claude
  works on just those. Changes are tracked by revision, so a stale write can be refused instead of overwriting what you just moved.
- **Your diagrams live in your repo.** Everything is plain files in a `.canvas/` folder next to your code: commit them, diff
  them, share them. Export to `.excalidraw`, PNG or SVG whenever you like.
- **Local and private.** The server listens on `127.0.0.1` only. No account, no cloud. The one network call it makes by
  itself is an update check against this GitHub repo, and `CANVAS_NO_UPDATE_CHECK=1` turns it off.

## Quick start: pick your way in

### A. Inside a project: diagrams of the code you have

Claude Code runs in your project folder, so it can read your files. Ask it to *"draw the architecture of this repo"* or
*"diagram how a request flows from the router to the database"* and it looks at the real code first.

```sh
npm i -g git+https://github.com/andreivasilache/claudraw.git   # once, Node 20+
cd ~/projects/my-app
canvas init && canvas                                           # then open http://127.0.0.1:8787
```

The diagrams land in `.canvas/` next to your code, so you commit and review them like anything else.

### B. Standalone: a personal whiteboard, no project needed

Just want to think out loud and get diagrams? Make an empty folder and treat it as your diagram notebook. Nothing is
installed globally; it all lives in that folder:

```sh
mkdir my-diagrams && cd my-diagrams
npm init -y
npm i git+https://github.com/andreivasilache/claudraw.git
npx claudraw init && npx claudraw                               # then open http://127.0.0.1:8787
```

Nothing to read, nothing to configure: describe a flow, a plan or an idea and it appears on the canvas. Make the folder a git
repo (or put it in a synced folder) and your diagrams go with you. Next time, `cd my-diagrams && npx claudraw`.

Either way, type into the Claude Code panel on the right. Details and options are in [Install](#install) below.

## What you can make

| | |
|---|---|
| **Flows and architecture** | Flowcharts with decisions and loops (from Mermaid or built directly), architecture diagrams with groups and labelled arrows, trees, cycles |
| **Time and people** | Timelines with lanes, sequence diagrams, kanban boards, tables, 2×2 quadrants |
| **Ideas** | Mind maps with details inside the boxes, sticky-note boards |
| **Numbers** | Column, bar, line, area, pie, donut, scatter, funnel and waterfall charts |
| **Anything else** | Free-form drawing from lines, shapes and text. See the racing car below. |

And around the drawing:

- **Notes on any box**, such as examples, sources, facts, decisions and open questions. Claude reads them before touching a
  box and saves what you settle in conversation, so the reasoning is still there next week.
- **Decisions.** Notes marked as a decision or a question carry a status (open, decided, reversed). The **Decisions** tab
  collects them across the diagram, so you can see what is still open at a glance. Reversing a decision keeps the old
  reasoning in the log instead of deleting it. Ask for "export the decisions" and Claude writes a `DECISIONS.md` in your
  project root, grouped into open, decided and reversed.
- **History and undo.** Every change Claude makes is saved first; step back from the History menu or by asking for an undo.
- **Several diagrams per project**, and several projects on one server and one port.
- **Per-diagram style and rules** in the [**Context** tab](#make-it-yours-the-context-tab): look (sketchy or clean), corners, font,
  a colour legend, a word limit per box, and plain-words rules for how Claude works with you.
- **Animations and Present mode.** Turn a diagram into a presentation: each step reveals some boxes (they fade in), arrows
  are drawn from start to end with their label arriving last, and earlier steps dim so the new one stands out. Steps can carry
  a caption. Build them in the **Steps** panel or just ask Claude ("make a presentation that reveals this layer by layer");
  a diagram can hold several, saved with it in `.canvas/animation.json`. Click **Present** and advance one step per click.
- **Export** as `.excalidraw` (opens on excalidraw.com), PNG or SVG, from the Export menu.
- **Your choice of agent.** Claude Code by default, or [OpenCode](#bring-your-own-model-opencode) to drive other models,
  including local and self-hosted ones. How well that works depends on the model.

## See it work

Every picture below is one prompt, typed into the side panel, with the result straight from the canvas.

### An architecture, with a detail line in every box

![Web app architecture drawn left to right with labelled arrows](docs/images/architecture.png)

> *In a new diagram named "Architecture", draw a simple web app architecture, left to right. Don't ask me questions, just
> draw it. Boxes: Browser, CDN, API, Auth service, Database, Cache. Browser goes to CDN and to API; API goes to Auth service,
> Database and Cache. Label the arrows (HTTPS, JWT, SQL, cache lookup). Put one short detail line under each box saying what
> it does.*

### A timeline with lanes, sized by duration

![Roadmap timeline with Product, Engineering and Marketing lanes](docs/images/roadmap-timeline.png)

> *In a new diagram named "Roadmap", draw a timeline for Q1 to Q3 with three lanes: Product, Engineering, Marketing. One or
> two items per lane with start and end months, for example Product: "Beta" Jan–Mar, "Launch" Apr–May; Engineering: "API v2"
> Feb–Apr, "Mobile app" May–Aug; Marketing: "Landing page" Mar–Apr, "Launch campaign" May–Jun.*

### A mind map

![Mind map with Launch in the centre and four branches](docs/images/mindmap.png)

> *In a new diagram named "Launch checklist", draw a mind map with the centre "Launch" and four branches: Product (tests,
> docs), Marketing (site, announcement), Support (FAQ, on-call), Legal (privacy policy, terms). Two or three short sub-items
> per branch.*

### And when you just want something fun

![A racing car drawn from lines and shapes](docs/images/racing-car.png)

> *In a new diagram, draw a racing car, make it AWESOME!!!*

That is not a template. Claude composed the car, the speed lines and the title from shapes, then looked at its own
screenshot and noted that the red comes out salmon-pink in dark mode.

## Make it yours: the Context tab

Claude reads the **Context** tab on every request, so a diagram follows *your* conventions without you repeating them. It has
three layers:

- **How Claude works with you**: standing rules in plain words, shared by every diagram in the project ("keep replies short",
  "change only what I selected", "save every decision as a note"). They are advice to the agent, so how closely they are
  followed depends on the model.
- **Diagram style**: a colour legend (with what the arrows mean and what stays uncoloured), look (sketchy or clean), corners,
  arrow type, font, spacing, text size, how much to explain inside a box, and a word limit per box. The drawing engine
  applies these itself.
- **About this diagram**: what it is for, who reads it, and the terms the boxes do not spell out.

Claude can fill it in too: ask it for a legend for an existing diagram and it reads the colours in use (`suggest_legend`),
proposes one, and saves it with `set_context`; the tab updates at once. Edit `.canvas/context.json` by hand only if you
must: the running server takes the edit and lists in the tab anything it could not use.

<table>
<tr>
<td width="30%"><img src="docs/images/context-tab.png" alt="The Context tab with a colour legend and style settings"></td>
<td><img src="docs/images/context-runbook.png" alt="An incident runbook coloured by the legend: green start, yellow decisions, red failure path"></td>
</tr>
</table>

The setup behind that picture, in a new diagram called "Incident runbook":

- **Colour legend:** red = customer impact, green = automatic step, yellow = needs a human decision.
- **Style:** sharp corners, clean look, elbow arrows, code font, at most 5 words per box.
- **About this diagram:** *Runbook for the on-call engineer during a database outage. Read at 3 a.m., so it must be
  scannable. "SEV1" means customers cannot check out. "Failover" means promoting the replica to primary.*

Then one prompt that never mentions colour:

> *Draw the runbook for a SEV1 database outage, top to bottom. Detect the alert, check the primary, decide whether to fail
> over, promote the replica, update the connection strings, verify checkout works, announce recovery, write the postmortem.
> Include what happens if the replica is also unhealthy.*

Claude coloured the start green, both decisions yellow and the "Replica also unhealthy" box red, from the legend alone, kept
every box under five words, and asked no questions. Change the style in the tab and ask for a redraw to see the same content
in another look.

## Bring your own model: OpenCode

claudraw is not tied to one model. The panel can run [OpenCode](https://opencode.ai), an open-source terminal coding agent
that talks to many model providers, including local and self-hosted ones. Pick it from the agent dropdown at the top of the
panel (**Claude Code ▾ → OpenCode**), or choose **Settings…** in the same dropdown to add entries, for example one per model.
Install OpenCode separately and configure its providers and keys in its own config; claudraw starts it for you, connects it to
the canvas tools and hands it the same working rules.

**Why you might want it**

- **Choose your model.** Use whatever OpenCode supports, including models your company has approved.
- **Keep it local.** With a local or self-hosted model, your prompts and diagrams go only to the provider you configured. The
  canvas itself already runs on your machine and offline.
- **Control cost.** Draw routine diagrams with a cheaper or local model, and keep a stronger one for hard ones.
- **Compare.** Run the same prompt with two models and look at the result side by side.

**Be realistic:** drawing means calling many tools with exact arguments, and that is where models differ most. claudraw adds
guardrails for OpenCode: when the diagram type is not already clear, the agent must show two or three options with a sketch and
wait for your choice, tool results return ids, common argument mistakes are corrected, and a reminder follows each drawing. But **the result depends on the
model's performance.** Strong tool-calling models do well; small ones can pick the wrong arguments, skip steps or need a retry.
Claude Code is the reference experience, so if something fails with OpenCode, try a simpler prompt or a stronger model first,
and [open an issue](https://github.com/andreivasilache/claudraw/issues) with what you saw.

![OpenCode in the side panel explaining why it chose a timeline, next to the dated timeline on the canvas](docs/images/opencode-timeline.png)

<details>
<summary>The prompt used above: messy meeting notes, where the agent has to choose the diagram itself</summary>

```
Turn these notes into the clearest diagram you can, and tell me which type you chose and why.

- launch is 14 June, hard date, the conference is that week
- design freeze 20 April, Maria owns it, but she is out 5-9 May
- backend: auth rewrite (Dan, 3 weeks), billing migration (Dan + Ioana, 4 weeks, can't start before the auth rewrite is done), search v2 (Ioana, 5 weeks)
- mobile app needs auth done first, then 4 weeks of work (Tomas), store review takes about 1 week and can't be skipped
- marketing site and launch video: Ana, starts 1 May, 6 weeks
- QA regression pass: 2 weeks after everything else is code complete
- risk: billing migration touches live customer data, needs a rollback plan
- risk: Maria's absence overlaps with the mobile design review
```

</details>

## How it works

```mermaid
flowchart LR
  You([You]) -- "describe it" --> CC["Claude Code<br/>(terminal panel)"]
  CC -- "50+ MCP tools" --> S["claudraw server<br/>127.0.0.1:8787"]
  S -- "draws" --> C["Excalidraw canvas<br/>(your browser)"]
  C -- "your edits and selection" --> S
  S <--> F[("<code>.canvas/</code><br/>in your project")]
```

claudraw is three things in one process: an **MCP server** that gives Claude drawing tools, a **web page** (Excalidraw, notes,
history, a terminal), and a **terminal** running the agent you choose. `canvas init` registers the server in your project's
`.mcp.json`, so Claude Code finds the tools by itself. The rules Claude follows (selection is the scope, plan before drawing,
save notes) travel with the server, so they update when you update the tool.

## Try these next

Once you have a diagram on the canvas:

- *Select three boxes, then:* "Recolour just the selected boxes green and add a note on each saying why we chose it."
- "Turn this flowchart into a timeline."
- "Add a note on the Auth service with three open questions, mark them as open."
- "Make a presentation that reveals this architecture layer by layer, with a caption on each step."
- "Walk through this sequence diagram as an animation, one message per step, with a caption on why it happens."
- "Which decisions are still open? Export them to DECISIONS.md."
- "Undo that." (or open **History** and pick a point)
- "Export it as SVG."

## Status

claudraw is young (v1.2.0) and has been **tested on macOS only**. Small models can still stumble on the stricter tools; the
[roadmap](ROADMAP.md) lists what is known to be unfinished. Bug reports and ideas are welcome:
[open an issue](https://github.com/andreivasilache/claudraw/issues).

---

## Install

Needs **Node 20+**, **git**, and the agent you want in the side panel (for example [Claude Code](https://claude.com/claude-code)).

```sh
npm i -g git+https://github.com/andreivasilache/claudraw.git
canvas --version
```

To pin a release, add its tag: `...claudraw.git#v1.2.0` (see the [tags](https://github.com/andreivasilache/claudraw/tags)).
The UI is prebuilt and committed (`dist/`), so nothing is compiled for the UI during the install.

> **Tested on macOS only.** It is written to be portable, but Linux and Windows have not been tried, so expect rough edges
> there and please [open an issue](https://github.com/andreivasilache/claudraw/issues) if something breaks.
> `node-pty` (the terminal) ships prebuilt binaries for macOS and Windows; on Linux npm compiles it during the install, which
> needs Python 3, `make` and a C++ compiler (`build-essential` on Debian/Ubuntu).

claudraw is a local tool: it listens on `127.0.0.1` only and runs a shell in the browser, so never expose its port. See
[SECURITY.md](SECURITY.md).

## Use it in a project

```sh
cd ~/projects/my-app
canvas init          # once per project
canvas               # start the server (http://127.0.0.1:8787)
```

`canvas init [dir]` is safe to run again; it never overwrites existing data:

1. creates `.canvas/` with the files that are missing (empty diagram, context, rules, diagram list), in the current format;
2. adds or updates the `canvas` entry in `.mcp.json` (`type: http`, `http://127.0.0.1:<port>/p/<id>/mcp`), leaving other servers alone;
3. adds a short section to `CLAUDE.md` between `<!-- canvas:start -->` and `<!-- canvas:end -->` (the file is created if needed; text outside the markers is never touched);
4. registers the project in `~/.config/canvas/projects.json`.

`canvas` serves the project of the current folder (it must have been set up with `canvas init`). If canvas is already running
on the port, for example from another project, the new `canvas` hands its project to that server and exits, so several
projects share one server and one port. Open the project list at http://127.0.0.1:8787 (the project itself is at `/p/<id>`).
The `canvas` MCP server only exists while `canvas` is running.

A run lists only the projects it was started for or that were added to it since; the registry may hold more.
`canvas --all` shows every project in the registry.

### Several projects in one repo (a workspace)

A notebook repo can hold several projects, each with its own diagrams, Context tab, notes, history, agent panel and readable
copy. Make each project a subfolder and set it up once:

```sh
cd ~/notes                       # one git repo
canvas init work/roadmap         # each project is a folder with its own .canvas/
canvas init personal/reading
canvas                           # no .canvas/ here: serves every project below (up to 3 levels deep)
```

`canvas` in a folder without `.canvas/` treats it as a workspace and serves each project in its subfolders (hidden folders,
`node_modules` and a project's own subfolders are not searched). `canvas check` at the workspace root checks every project.

A project can itself be a workspace, with diagrams of its own and projects in its subfolders: **+ New project** in its
section on the list page makes one in its `canvas/` subfolder (created with the first one, so the folder gets one new entry;
projects already elsewhere stay where they are), `canvas init <subfolder>` makes one anywhere below it, and `canvas` in it
serves it and its projects. Inside a
project only subfolders set up with `canvas init` count (a `.canvas/` and the canvas entry in `.mcp.json`), so a stray
`.canvas/` such as a test fixture is not picked up. The project keeps its list in `.canvas/projects.json`: **+ New project**,
**Add existing folder** and `canvas init` add to it, **Remove** takes the project out (its folder is not touched), and from
then on that list is what `canvas` serves, so a removed project does not come back on the next start.

The list page shows one section per workspace: its own diagrams, then its projects as cards. **New workspace** at the bottom
takes a folder anywhere (a new one, or an existing repo) and sets up the workspace in its `canvas/` subfolder, so the folder
itself gets one new entry; the full path is shown before Create:

```
shop/
├── src/                 your code, untouched
└── canvas/              the workspace: its diagrams (.canvas/, .mcp.json, CLAUDE.md)
    ├── api/             a project made with + New project
    └── billing/
```

`canvas` in `shop/` serves `canvas/` and its projects, and **Add existing folder** with `shop/` adds `canvas/`. The workspace
is named after the folder (`shop`), not `canvas`. Workspaces made before this keep their layout. The default location for
a new workspace is next to the one canvas was started in, never inside it (where it would be one of its projects).

Start Claude Code from the panel or inside a project's folder: a `.mcp.json` at the workspace root can point at only one
project, so a session started there has no canvas tools. For a workspace in `canvas/`, that folder is where the agent works
on the workspace's own diagrams.

## A readable copy of every diagram

While canvas runs it keeps a copy of the project's diagrams in `docs/claudraw-diagrams/`, for anyone who does not have the
canvas open: Claude Code in another session, a reviewer on GitHub, `grep`.

- `<name>.md`: what is on the diagram, as text: boxes nested as drawn, the arrows between them, colours with their legend
  meaning, notes. An agent understands a diagram from this file without reading the Excalidraw JSON.
- `<name>.excalidraw.svg`: the picture, which GitHub shows. The scene is embedded in it, so excalidraw.com and the Excalidraw
  VS Code extension open it again as an editable diagram.
- `README.md`: what the files are, and one row per diagram.

Everything there is generated from `.canvas/` and rewritten on each change; edit the diagram, not these files. The Markdown is
updated whenever the server runs. The picture is drawn by an open canvas page, so a change made with the page closed leaves it
older than the diagram until a page opens again; the diagram's `.md` says so meanwhile. `canvas check` exits 1 while the copy
is behind (for a pre-commit hook or CI).

The copy only replaces or deletes files it wrote itself (listed in `.canvas/mirror.json`): a file of yours with the same
name is left alone and the diagram gets another name. In `.canvas/canvas.config.json`, `"mirror": "path/in/the/project"`
moves the folder and `"mirror": false` turns it off.

## Commands

| | |
|---|---|
| `canvas [start] [projectDir] [--all] [--port N] [--dev]` | Start the server for `projectDir` (default: the current folder), or add it to the canvas already running on the port; `canvas start` is the same. A folder without `.canvas/` is a workspace: every project in its subfolders is served. `--all` shows every registered project. The page is the built UI in `dist/`; `--dev` serves it through a Vite dev server instead (for working on claudraw). Default port 8787 (`CANVAS_PORT`). |
| `canvas init [dir] [--port N]` | Prepare a project (see above). `--port` is what goes into `.mcp.json`; an existing port there is kept. |
| `canvas init [dir] --update` | Rewrite only what is between the markers in `CLAUDE.md` and the canvas fields of `.mcp.json`. Does not touch `.canvas/`. |
| `canvas check [dir]` | Exit 1 when the readable copy in `docs/claudraw-diagrams/` is behind `.canvas/` (a Markdown file out of date, a picture missing or older than its diagram). Reads only. In a workspace, checks every project. |
| `canvas upgrade [dir] [--to X.Y.Z] [--all] [--check] [--yes]` | Install the newest version (or `--to`'s) with `npm i -g`, then run its `canvas init --update` in `dir`'s project (every project of a workspace; every registered one with `--all`). Asks first for a major version. `--check` only says whether a newer one exists. Does not touch `.canvas/`. |
| `canvas stop [dir] [--port N]` | Stop the canvas running on the port: `--port` (or `CANVAS_PORT`), else the one in `dir`'s `.mcp.json`, else 8787. The agent panel closes with it. Says so when nothing runs there. |
| `canvas --version` | The installed version. |

A project is added only with `canvas <dir>`, `canvas` in a workspace, `canvas init`, or **+ New project**, **New workspace** and
**Add existing folder** on the list page.

## Update

```sh
cd ~/projects/my-app
canvas upgrade            # newest version, then this project's CLAUDE.md section and .mcp.json
canvas upgrade --all      # the same, for every registered project
canvas upgrade --to 1.1.0 # a given version
```

Then restart canvas (`canvas stop`, then `canvas`): a running one keeps the version it started with (`canvas upgrade` names
it, and does not stop it, since the agent panel runs inside it). The data in `.canvas/` is upgraded by the new version when it first opens a project, keeping
a backup. A major version asks before installing (`--yes` skips the question). `canvas upgrade` replaces only the global npm
install; a git clone is updated with `git pull && npm install`. Versions before 1.2 have no `canvas upgrade`: update those once
by hand:

```sh
npm i -g git+https://github.com/andreivasilache/claudraw.git   # or ...claudraw.git#vX.Y.Z
# restart canvas, then in each project that uses it:
canvas init --update                                  # refresh the CLAUDE.md section and .mcp.json
```

The project list shows the installed version and, when the repo has a newer tag, which one. This is the only network call
claudraw makes by itself: a `git ls-remote --tags` against this GitHub repo, in the background with a short timeout, silent on
any error, nothing about you or your projects is sent. `CANVAS_NO_UPDATE_CHECK=1` turns it off.

The rules Claude follows (selection scope, notes, how to draw) are the MCP server's own instructions and `read_guide`, so they
update with the tool; the `CLAUDE.md` section only points to them.

## Data and compatibility

Everything is in `.canvas/` (the diagram, `notes.json`, `context.json`, `rules.json`, `diagrams.json`, `generated.json`,
`animation.json`, `history/`, and `diagrams/<id>/` for other diagrams). Every data file carries a `version` (`canvasVersion` in
`diagram.excalidraw`, which has its own Excalidraw `version`); a file without one is version 0.

- **Older project, newer tool:** on first open the missing migrations run (`server/migrate.ts`). Before that, each file that
  changes is copied to `.canvas/.backup-<old version>/`, and each is then rewritten atomically. Running it again does nothing.
- **Newer project, older tool:** the server does not write to it and shows "This project uses data format vN … Update
  claudraw". Update the tool.
- Package versions are semver. A change to the data format that older versions cannot read is a **major** version
  (see `CHANGELOG.md`).

Settings live outside the projects: `~/.config/canvas/projects.json` (the list) and `settings.json` (the agents the panel can
run, with API keys; mode 600). `CANVAS_PROJECTS` and `CANVAS_SETTINGS` point to other files.

## Develop and release

```sh
npm install
npm start -- ../some-project     # server with the Vite dev server
npm run typecheck && npm test
```

`dist/` and `public/fonts/` are committed on purpose: `npm i -g git+https://…` does not run a build that needs the dev
dependencies (a `prepare` script failed in that flow), and a global install should not have to compile anything. `npm version
<patch|minor|major>` rebuilds `dist/` (`build:ui`), adds it to the version commit and creates the tag; a test fails when `dist/` is
stale. Then:

```sh
git push && git push --tags
```

Do not name a script `build`: `npm i -g` from git then tries to run it before the dependencies are installed.

## Contributing, security, license

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [ROADMAP.md](ROADMAP.md) (what is planned and known to be
unfinished). MIT licensed, see [LICENSE](LICENSE); bundled fonts and libraries keep their own licenses,
see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

claudraw is an independent, community project. It is not affiliated with, endorsed by or sponsored by Anthropic. "Claude" and
"Claude Code" are trademarks of Anthropic, PBC; the logo only alludes to them to show what the tool works with.
