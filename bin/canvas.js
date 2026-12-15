#!/usr/bin/env node
// canvas [start] [projectDir] [--all] [--port N] [--dev]   start the server for this project (or hand it to the one already running)
// canvas init [dir] [--update] [--port N]   prepare a project (.canvas/, .mcp.json, CLAUDE.md)
// canvas check [dir]   exit 1 when the readable copy of the diagrams (docs/claudraw-diagrams) is behind .canvas/
// canvas upgrade [dir] [--to X.Y.Z] [--all] [--check] [--yes]   install the newest version, then refresh the projects' CLAUDE.md and .mcp.json
// canvas stop [dir] [--port N]   stop the canvas running on the port (dir's .mcp.json port, or 8787)
// canvas --version
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const pkg = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)

if (args.includes('--version') || args.includes('-v')) {
  console.log(JSON.parse(readFileSync(`${pkg}package.json`, 'utf8')).version)
  process.exit(0)
}
if (args.includes('--help') || args.includes('-h')) {
  console.log(`canvas [start] [projectDir] [--all] [--port N] [--dev]   serve projectDir (default: .); if canvas already runs on the port, add the project to it. --all shows every project in the registry; --dev serves the page through Vite (for working on claudraw)
canvas init [dir] [--update] [--port N]   prepare dir (default: .) for canvas; --update only refreshes CLAUDE.md and .mcp.json
canvas check [dir]   exit 1 when the readable copy of the diagrams (docs/claudraw-diagrams) is behind .canvas/ (for a pre-commit hook or CI)
canvas upgrade [dir] [--to X.Y.Z] [--all] [--check] [--yes]   install the newest version (or --to's) with npm, then run its canvas init --update in dir's projects (--all: every registered one); --check only says whether one is available
canvas stop [dir] [--port N]   stop the canvas running on --port (default: the port in dir's .mcp.json, else 8787); the agent panel closes with it
canvas --version`)
  process.exit(0)
}

// `canvas start` is plain `canvas` (next to `canvas stop`); a folder named start is ./start.
if (args[0] === 'start') args.shift()
const sub = ['init', 'check', 'upgrade', 'stop'].includes(args[0]) ? args[0] : null
const entry = `${pkg}server/${sub ?? 'index'}.ts`
const tsx = createRequire(import.meta.url).resolve('tsx/cli')
const child = spawn(process.execPath, [tsx, entry, ...(sub ? args.slice(1) : args)], { stdio: 'inherit' })
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
child.on('exit', (code) => process.exit(code ?? 0))
