import assert from 'node:assert/strict'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

// canvas stop against a real server on a spare port, with a throwaway registry.

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'canvas-stop-')))
const here = dirname(fileURLToPath(import.meta.url))
const BIN = join(here, '..', 'bin', 'canvas.js')
const { CANVAS_PORT: _, ...rest } = process.env
const env = { ...rest, CANVAS_PROJECTS: join(scratch, 'projects.json'), CANVAS_SETTINGS: join(scratch, 'settings.json'), CANVAS_NO_UPDATE_CHECK: '1' }
const canvas = (args: string[], cwd = scratch) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env, cwd })

const PORT = 20000 + Math.floor(Math.random() * 20000)
const base = `http://127.0.0.1:${PORT}`
const project = join(scratch, 'proj')
mkdirSync(join(project, '.canvas'), { recursive: true })
writeFileSync(join(project, '.mcp.json'), JSON.stringify({ mcpServers: { canvas: { type: 'http', url: `${base}/p/proj/mcp` } } }))

let server: ChildProcess | undefined
after(() => server?.kill())
const alive = () => fetch(`${base}/api/version`).then((r) => r.ok).catch(() => false)

test('canvas stop stops the server on the port in .mcp.json, then says nothing runs there', async () => {
  server = spawn(process.execPath, [BIN, project, '--port', String(PORT), '--prod'], { env, cwd: scratch, stdio: 'ignore' })
  const exited = new Promise<number | null>((r) => server!.on('exit', r))
  for (let i = 0; i < 100 && !(await alive()); i++) await new Promise((r) => setTimeout(r, 100))
  assert.ok(await alive(), 'the server did not start')

  // Only a POST from this machine stops it: not a GET, not another web origin.
  assert.equal((await fetch(`${base}/api/stop`)).status, 405)
  assert.equal((await fetch(`${base}/api/stop`, { method: 'POST', headers: { Origin: 'http://evil.example' } })).status, 403)
  assert.ok(await alive())

  let r = canvas(['stop'], project)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, new RegExp(`Stopped canvas \\S+ on port ${PORT}`))
  assert.equal(await exited, 0)
  assert.equal(await alive(), false)

  r = canvas(['stop', '--port', String(PORT)])
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout.trim(), `No canvas is running on port ${PORT}`)
})

test('canvas stop refuses an unknown option and a missing port', () => {
  let r = canvas(['stop', '--force'])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /unknown option --force/)
  r = canvas(['stop', '--port'])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /--port needs a number between 1 and 65535/)
})
