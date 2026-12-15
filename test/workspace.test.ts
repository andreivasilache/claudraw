import assert from 'node:assert/strict'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'

// A workspace: one folder (a notes repo) whose subfolders are canvas projects, each with its own diagrams.

// Real path: a spawned canvas sees its working folder that way (macOS's tmpdir is a symlink).
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'canvas-workspace-')))
const REGISTRY = join(scratch, 'projects.json')
process.env.CANVAS_PROJECTS = REGISTRY

const { addProject, classify, findProjects, getProject } = await import('../server/config.ts')
const { flush, schedule } = await import('../server/mirror.ts')

const here = dirname(fileURLToPath(import.meta.url))
const BIN = join(here, '..', 'bin', 'canvas.js')
const env = { ...process.env, CANVAS_PROJECTS: REGISTRY, CANVAS_SETTINGS: join(scratch, 'settings.json'), CANVAS_NO_UPDATE_CHECK: '1' }
const canvas = (args: string[], cwd?: string) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env, cwd })

let n = 0
/** A new workspace folder with these (relative) project folders, each with an empty `.canvas/`. */
function workspace(...projects: string[]) {
  const root = join(scratch, `ws${++n}`)
  for (const p of projects) mkdirSync(join(root, p, '.canvas'), { recursive: true })
  mkdirSync(root, { recursive: true })
  return root
}

test('findProjects: nested projects, not inside a project, hidden folders, node_modules or past the depth', () => {
  const root = workspace('work/proj-a', 'personal/proj-b', 'proj-c', 'proj-c/inner', '.hidden/proj-d', 'node_modules/proj-e', 'a/b/c/too-deep')
  mkdirSync(join(root, 'plain/notes'), { recursive: true })
  assert.deepEqual(findProjects(root), ['personal/proj-b', 'proj-c', 'work/proj-a'].map((p) => join(root, p)))
})

test('classify: a project is itself, a folder of projects is a workspace, anything else is neither', () => {
  const root = workspace('work/proj-a', 'proj-b')
  assert.deepEqual(classify(join(root, 'proj-b')), { workspace: null, projects: [join(root, 'proj-b')] })
  assert.deepEqual(classify(root), { workspace: root, projects: [join(root, 'proj-b'), join(root, 'work/proj-a')] })
  assert.deepEqual(classify(join(root, 'work/proj-a/.canvas')), { workspace: null, projects: [] })
})

test('classify: a project with subprojects is also their workspace; a bare .canvas/ inside it (a fixture) is not one', () => {
  const root = workspace('app', 'app/api', 'app/test/fixtures/v0')
  writeFileSync(join(root, 'app/api/.mcp.json'), JSON.stringify({ mcpServers: { canvas: { type: 'http', url: 'http://127.0.0.1:8787/p/api/mcp' } } }))
  const app = join(root, 'app')
  assert.deepEqual(classify(app), { workspace: app, projects: [app, join(app, 'api')] })
  assert.deepEqual(classify(join(app, 'api')), { workspace: null, projects: [join(app, 'api')] })
})

test('classify: a folder whose workspace is in canvas/ serves it and its projects; it is named after the folder', () => {
  const root = workspace('store/canvas', 'store/canvas/orders', 'store/src/fixtures/v0')
  writeFileSync(join(root, 'store/canvas/orders/.mcp.json'), JSON.stringify({ mcpServers: { canvas: { type: 'http', url: 'http://127.0.0.1:8787/p/orders/mcp' } } }))
  const store = join(root, 'store')
  assert.deepEqual(classify(store).projects, [join(store, 'canvas'), join(store, 'canvas/orders'), join(store, 'src/fixtures/v0')])
  assert.equal(addProject(join(store, 'canvas')).name, 'store')
  assert.equal(addProject(join(store, 'canvas/orders')).name, 'orders')
})

test('canvas check in a workspace checks every project and names the one that is behind', async () => {
  const root = workspace('ok', 'behind')
  const copy = async (dir: string) => {
    const p = getProject(addProject(join(root, dir)).id)!
    schedule(p, 0)
    await flush(p)
  }
  await copy('ok')
  let r = canvas(['check', root])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /ok: docs\/claudraw-diagrams\/ is up to date/)
  assert.match(r.stderr, /behind: the readable copy in docs\/claudraw-diagrams\/ is behind/)
  await copy('behind')
  r = canvas(['check'], root)
  assert.equal(r.status, 0, r.stderr)
  r = canvas(['check', join(scratch, 'nowhere')])
  assert.equal(r.status, 1)
})

test('canvas with no project here or below says so', () => {
  const empty = join(scratch, 'empty')
  mkdirSync(empty)
  const r = canvas(['--port', '1', '--prod'], empty)
  assert.equal(r.status, 1)
  assert.match(r.stderr, /No \.canvas\/ in .* or in its subfolders/)
})

// ---------------------------------------------------------------- a real server
const PORT = 20000 + Math.floor(Math.random() * 20000)
const base = `http://127.0.0.1:${PORT}`
const servers: ChildProcess[] = []
after(() => servers.forEach((s) => s.kill()))

async function up() {
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${base}/api/version`).then((r) => r.ok).catch(() => false)) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('the server did not start')
}
const get = (path: string) => fetch(base + path).then((r) => r.json())
const post = (path: string, body: object) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

test('canvas in a workspace serves its projects; another workspace joins; New project sets one up', async () => {
  const one = workspace('work/proj-a', 'personal/proj-b')
  const s = spawn(process.execPath, [BIN, '--port', String(PORT)], { env, cwd: one, stdio: 'ignore' })
  servers.push(s)
  await up()
  // The page is the built dist/ without --prod: Vite's dev files, cached as immutable, go stale between installs (blank page).
  const page = await (await fetch(`${base}/w/proj-a/`)).text()
  assert.match(page, /\/assets\/index-/)
  assert.doesNotMatch(page, /@vite\/client/)
  const names = async () => ((await get('/api/projects')) as { name: string }[]).map((p) => p.name).sort()
  assert.deepEqual(await names(), ['proj-a', 'proj-b'])
  assert.deepEqual((await get('/api/projects/workspaces')).workspaces, [one])

  const two = workspace('proj-c')
  const r = canvas(['--port', String(PORT)], two)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /already running; added\n\s+proj-c/)
  assert.deepEqual(await names(), ['proj-a', 'proj-b', 'proj-c'])
  assert.deepEqual((await get('/api/projects/workspaces')).workspaces, [one, two])

  const res = await post('/api/projects/new', { path: join(one, 'work', 'roadmap'), name: 'Roadmap' })
  assert.equal(res.status, 200)
  const made = await res.json()
  const dir = join(one, 'work', 'roadmap')
  for (const f of ['.canvas/diagram.excalidraw', '.canvas/context.json', 'CLAUDE.md']) assert.ok(existsSync(join(dir, f)), f)
  assert.equal(JSON.parse(readFileSync(join(dir, '.mcp.json'), 'utf8')).mcpServers.canvas.url, `${base}/p/${made.id}/mcp`)
  assert.deepEqual(await names(), ['Roadmap', 'proj-a', 'proj-b', 'proj-c'])
  assert.equal((await get(`/p/${made.id}/api/diagrams`)).diagrams[0].id, 'main')

  // "+ Subproject": a new project inside a project; the next canvas in that project serves both.
  const parent = join(two, 'proj-c')
  assert.equal((await post('/api/projects/new', { path: join(parent, 'api') })).status, 200)
  assert.deepEqual(classify(parent).projects, [parent, join(parent, 'api')])

  // URLs that say where a project is: /w/<workspace>/ and /w/<workspace>/p/<project>/; a project not in it is a 404.
  const status = (path: string) => fetch(base + path).then((r) => r.status)
  assert.equal(await status('/w/proj-c/api/diagrams'), 200)
  assert.equal(await status('/w/proj-c/p/api/api/diagrams'), 200)
  assert.equal(await status('/w/proj-c/p/proj-a/api/diagrams'), 404)
  assert.equal(await status('/w/api/api/diagrams'), 404)
  assert.equal(await status('/p/api/api/diagrams'), 200)

  // Refused: an existing project, a missing parent folder, a file.
  assert.match((await (await post('/api/projects/new', { path: dir })).json()).error, /already a canvas project/)
  assert.match((await (await post('/api/projects/new', { path: join(one, 'no', 'such') })).json()).error, /parent folder does not exist/)
  writeFileSync(join(one, 'file.txt'), 'x')
  assert.match((await (await post('/api/projects/new', { path: join(one, 'file.txt') })).json()).error, /Not a folder/)
})

test('New workspace sets up canvas/ in the folder; adding or starting in the folder finds it there', async () => {
  const loc = join(scratch, 'new-ws')
  mkdirSync(loc)
  const res = await post('/api/projects/new', { path: join(loc, 'shop'), name: 'shop', workspace: true })
  assert.equal(res.status, 200)
  const made = await res.json()
  const dir = join(loc, 'shop', 'canvas')
  for (const f of ['.canvas/diagram.excalidraw', '.mcp.json', 'CLAUDE.md']) assert.ok(existsSync(join(dir, f)), f)
  assert.ok(!existsSync(join(loc, 'shop', '.canvas')))
  assert.equal(made.name, 'shop')
  // "+ New project" in it: the workspace's folder is canvas/, so its projects go there too.
  assert.equal((await post('/api/projects/new', { path: join(dir, 'api') })).status, 200)
  const list = (await get('/api/projects')) as { id: string; name: string; path: string; workspace: string | null; projectsDir?: string }[]
  assert.equal(list.find((p) => p.path === join(dir, 'api'))?.workspace, made.id)
  assert.equal(list.find((p) => p.id === made.id)?.projectsDir, dir)

  // Refused: a folder that already has its workspace, or is a project itself.
  assert.match((await (await post('/api/projects/new', { path: join(loc, 'shop'), workspace: true })).json()).error, /already a canvas project/)
  assert.match((await (await post('/api/projects/new', { path: join(dir, 'api'), workspace: true })).json()).error, /already a canvas project/)
  assert.match((await (await post('/api/projects/new', { path: join(loc, 'no', 'such'), workspace: true })).json()).error, /parent folder does not exist/)

  // "Add existing folder" with the folder adds its canvas/, not a new .canvas/ at its root.
  const added = await (await post('/api/projects/add', { path: join(loc, 'shop') })).json()
  assert.equal(added.id, made.id)

  // canvas in the folder hands canvas/ and its projects to the running server; new workspaces default next to the folder.
  const other = workspace('canvas', 'canvas/web')
  writeFileSync(join(other, 'canvas/web/.mcp.json'), JSON.stringify({ mcpServers: { canvas: { type: 'http', url: `${base}/p/web/mcp` } } }))
  const r = canvas(['--port', String(PORT)], other)
  assert.equal(r.status, 0, r.stderr)
  const paths = ((await get('/api/projects')) as { path: string }[]).map((p) => p.path)
  for (const p of ['canvas', 'canvas/web']) assert.ok(paths.includes(join(other, p)), p)
  assert.ok((await get('/api/projects/workspaces')).workspaces.includes(scratch))
})

test('a project lists the projects made, added or set up in it; a removed one stays out after a restart', async () => {
  const main = workspace('main', 'main/old')
  writeFileSync(join(main, 'main/old/.mcp.json'), JSON.stringify({ mcpServers: { canvas: { type: 'http', url: `${base}/p/old/mcp` } } }))
  const root = join(main, 'main')
  const list = () => JSON.parse(readFileSync(join(root, '.canvas/projects.json'), 'utf8')).projects
  // A project made before the list: its set-up subfolders are found, then written down with the first new one.
  assert.deepEqual(classify(root).projects, [root, join(root, 'old')])
  const made = await (await post('/api/projects/new', { path: join(root, 'api') })).json()
  assert.deepEqual(list(), ['api', 'old'])
  mkdirSync(join(root, 'docs'))
  assert.equal((await post('/api/projects/add', { path: join(root, 'docs'), link: true })).status, 200)
  mkdirSync(join(root, 'web'))
  assert.equal(canvas(['init', join(root, 'web'), '--port', String(PORT)]).status, 0)
  assert.deepEqual(list(), ['api', 'docs', 'old', 'web'])

  assert.equal((await post('/api/projects/remove', { id: made.id })).status, 200)
  assert.deepEqual(list(), ['docs', 'old', 'web'])
  assert.ok(existsSync(join(root, 'api/.canvas')), 'the folder is not touched')
  assert.deepEqual(classify(root).projects, [root, ...['docs', 'old', 'web'].map((p) => join(root, p))])
})

test('a workspace that is a project itself: new workspaces default next to its folder, not inside it', async () => {
  const notes = join(workspace('notes', 'notes/api'), 'notes')
  writeFileSync(join(notes, 'api/.mcp.json'), JSON.stringify({ mcpServers: { canvas: { type: 'http', url: `${base}/p/api/mcp` } } }))
  const r = canvas(['--port', String(PORT)], notes)
  assert.equal(r.status, 0, r.stderr)
  const ws = (await get('/api/projects/workspaces')).workspaces as string[]
  assert.ok(ws.includes(dirname(notes)))
  assert.ok(!ws.includes(notes))

  // "+ New project" goes in its canvas/, made with the first one, so the folder gets one new entry.
  type Listed = { id: string; path: string; workspace: string | null; projectsDir?: string }
  const listed = async () => (await get('/api/projects')) as Listed[]
  const self = (await listed()).find((p) => p.path === notes)!
  assert.equal(self.projectsDir, join(notes, 'canvas'))
  const res = await post('/api/projects/new', { path: join(notes, 'canvas', 'web'), name: 'web' })
  assert.equal(res.status, 200, await res.clone().text())
  const web = (await listed()).find((p) => p.path === join(notes, 'canvas', 'web'))!
  assert.equal(web.workspace, self.id)
  assert.equal(web.projectsDir, undefined)
  assert.deepEqual(JSON.parse(readFileSync(join(notes, '.canvas/projects.json'), 'utf8')).projects, ['api', 'canvas/web'])
  assert.deepEqual(classify(notes).projects, [notes, join(notes, 'api'), join(notes, 'canvas/web')])
  // Only a project's canvas/ is made on the way; any other missing parent is still refused.
  assert.match((await (await post('/api/projects/new', { path: join(notes, 'nope', 'x') })).json()).error, /parent folder does not exist/)
})

test('canvas start is canvas; a folder that does not exist is an error, not a crash', () => {
  const r = canvas(['start', join(scratch, 'nowhere'), '--port', '1', '--prod'])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /^Not a folder: .*nowhere\./)
  assert.doesNotMatch(r.stderr, /at addProject/)
})
