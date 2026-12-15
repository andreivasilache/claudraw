// canvas stop [dir] [--port N]
//   Stops the canvas running on the port: --port (or CANVAS_PORT), else the one in dir's .mcp.json, else 8787. The agent
//   panel closes with it. Nothing running there is not an error.
import { resolve } from 'node:path'
import { projectPort } from './setup.ts'
import { runningVersion } from './version.ts'

const args = process.argv.slice(2)
const unknown = args.filter((a) => a.startsWith('--') && a !== '--port')
const dir = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--port')

function fail(msg: string): never {
  console.error(`canvas stop: ${msg}`)
  process.exit(1)
}

if (unknown.length) fail(`unknown option ${unknown[0]} (usage: canvas stop [dir] [--port N])`)
const port = projectPort(args, resolve(dir ?? '.'))
if (Number.isNaN(port)) fail('--port needs a number between 1 and 65535')

const running = await runningVersion(port)
if (!running) {
  console.log(`No canvas is running on port ${port}`)
  process.exit(0)
}
const r = await fetch(`http://127.0.0.1:${port}/api/stop`, { method: 'POST', signal: AbortSignal.timeout(5000) }).catch((e) => fail(`canvas ${running} on port ${port} did not answer (${e?.message ?? e})`))
// A version without /api/stop answers with its page (or 404), not with { ok: true }.
const body = await r.json().catch(() => null)
if (!r.ok && r.status !== 404) fail(`canvas ${running} on port ${port} refused to stop (${r.status})`)
if (body?.ok !== true) fail(`canvas ${running} on port ${port} is too old to be stopped this way: press Ctrl-C in its terminal`)

// It answers before exiting: wait until the port is free, so a `canvas` run right after starts a new server.
let up: string | null = running
for (let i = 0; i < 50 && up; i++) {
  await new Promise((t) => setTimeout(t, 100))
  up = await runningVersion(port)
}
if (up) fail(`canvas ${running} on port ${port} said it would stop but is still running`)
console.log(`Stopped canvas ${running} on port ${port}`)
