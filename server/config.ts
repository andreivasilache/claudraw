import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { FORMAT, prepareProject, writeAtomic, type Prepared } from './migrate.ts'
import { mcpId } from './setup.ts'
import type { Project } from './project.ts'

// canvas [projectDir] [--all] [--port N] [--dev]
// One server (one port) for every project, but a run only shows the project it was started for (projectDir, or the current
// folder) and the ones added to it afterwards; --all shows everything in the registry.
const args = process.argv.slice(2)
const valueFlags = new Set(['--port'])
const positional: string[] = []
const flags = new Map<string, string>()
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (!a.startsWith('--')) positional.push(a)
  else if (valueFlags.has(a)) flags.set(a, args[++i] ?? '')
  else flags.set(a, '')
}

export const PORT = Number(flags.get('--port') ?? process.env.CANVAS_PORT ?? 8787)
/** The page from the built dist/, unless --dev (npm start, npm run dev) serves it through Vite. Vite's dev server marks its
 *  dependency files immutable under a hash that does not change between installs, so a browser that once opened another
 *  canvas on the same port loads stale ones and shows a blank page. --prod is still accepted (the default). */
export const PROD = !flags.has('--dev')
export const ALL = flags.has('--all')
const LOCAL_HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`]
/** Only requests addressed to this local server (blocks DNS rebinding) and not from another web origin (blocks CSRF). */
export function isLocalRequest(req: { headers: { host?: string; origin?: string } }, originRequired = false) {
  const { host = '', origin } = req.headers
  return LOCAL_HOSTS.includes(host) && (origin ? LOCAL_HOSTS.some((h) => origin === `http://${h}`) : !originRequired)
}

// ---------------------------------------------------------------- project list
export type Entry = { id: string; name: string; path: string }

const REGISTRY = process.env.CANVAS_PROJECTS ?? join(homedir(), '.config', 'canvas', 'projects.json')
const expand = (p: string) => resolve(p.startsWith('~') ? join(homedir(), p.slice(1)) : p)
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'
/** A project's name when none is given: its folder's, or for a workspace kept in `<folder>/canvas/`, that folder's. */
const defaultName = (dir: string) => basename(basename(dir) === WORKSPACE_DIR ? dirname(dir) : dir)

let entries: Entry[] = []
/** The ids this run shows; null shows the whole registry (--all). */
let visible: Set<string> | null = null
const built = new Map<string, Project>()
/** What preparing each project's `.canvas/` (migrations, format check) did, by `.canvas/` path; done once per server run. */
const prepared = new Map<string, Prepared>()

function prepare(dir: string): Prepared {
  let r = prepared.get(dir)
  if (!r) {
    try {
      r = prepareProject(dir)
    } catch (e: any) {
      // A failed migration leaves the files as they were (they are replaced atomically, one at a time): do not write on top of them.
      r = { locked: `Could not upgrade the project's data (${e?.message ?? e}). Nothing was lost: copies of the original files are in .canvas/.backup-*/.`, migrated: [], backups: [] }
    }
    if (r.migrated.length) console.log(`Upgraded ${dir} to data format v${FORMAT} (${r.migrated.length} files; copies in ${r.backups.join(', ')})`)
    if (r.locked) console.error(`${dir}: ${r.locked}`)
    prepared.set(dir, r)
  }
  return r
}

function save() {
  mkdirSync(dirname(REGISTRY), { recursive: true })
  const tmp = `${REGISTRY}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(entries, null, 2) + '\n')
  renameSync(tmp, REGISTRY)
}

/** `link`: also put it in the list of the project that holds its folder (New project, Add existing folder, `canvas init`). */
export function addProject(path: string, name?: string, { link = false } = {}): Entry {
  const dir = expand(path.trim())
  if (!isDir(dir)) throw new Error(`Not a folder: ${dir}`)
  if (link) linkProject(dir)
  const known = entries.find((e) => e.path === dir)
  if (known) return visible?.add(known.id), known
  const base = slug(name || defaultName(dir))
  let id = base
  for (let n = 2; entries.some((e) => e.id === id); n++) id = `${base}-${n}`
  const entry = { id, name: name?.trim() || defaultName(dir), path: dir }
  entries.push(entry)
  visible?.add(id)
  save()
  return entry
}

export function removeProject(id: string) {
  const gone = entries.find((e) => e.id === id)
  if (gone) unlinkProject(gone.path)
  entries = entries.filter((e) => e.id !== id)
  visible?.delete(id)
  for (const k of built.keys()) if (k.startsWith(`${id}/`)) built.delete(k)
  prepared.clear()
  save()
}

const shown = () => entries.filter((e) => !visible || visible.has(e.id))
/** The outermost listed project whose folder holds `p`: its workspace. None when `p` is a workspace itself. */
const outermost = (list: Entry[], p: Entry) => list.filter((q) => p.path.startsWith(q.path + '/')).sort((a, b) => a.path.length - b.path.length)[0]
/** A project's page at the URL that shows where it is: /w/<workspace>/p/<project>/, or /w/<project>/ for a workspace. */
const pageUrl = (p: Entry, ws: Entry | undefined) => (ws ? `/w/${encodeURIComponent(ws.id)}/p/${encodeURIComponent(p.id)}/` : `/w/${encodeURIComponent(p.id)}/`)
/** Where "+ New project" puts a workspace's projects: its canvas/ subfolder, or the workspace's folder when it is that
 *  canvas/ (New workspace), so a folder set up with `canvas init` gets one new entry rather than one per project. */
export const projectsDir = (root: string) => (basename(root) === WORKSPACE_DIR ? root : join(root, WORKSPACE_DIR))
/** `projectsDir` is set for a workspace (`workspace` null). */
export const listProjects = () => {
  const list = shown()
  return list.map((e) => {
    const ws = outermost(list, e)
    return { ...e, workspace: ws?.id ?? null, url: pageUrl(e, ws), ...(ws ? {} : { projectsDir: projectsDir(e.path) }), exists: existsSync(e.path), hasCanvas: isProject(e.path) }
  })
}

/** The project's original diagram, kept where it always was (.canvas/diagram.excalidraw, notes.json, history/...). */
export const MAIN = 'main'
/** Other diagrams live in .canvas/diagrams/<id>/, each with its own scene, notes, animations and history. */
export const diagramsDir = (p: Pick<Project, 'dir'>) => join(p.dir, 'diagrams')
export const DIAGRAM_ID = /^[a-z0-9][a-z0-9-]{0,59}$/

/** `.canvas/canvas.config.json`: optional per-project settings ({} when missing or invalid). */
export function canvasConfig(dir: string): { diagram?: unknown; mirror?: unknown } {
  try {
    const c = JSON.parse(readFileSync(join(dir, 'canvas.config.json'), 'utf8'))
    return c && typeof c === 'object' ? c : {}
  } catch {
    return {} // no config or invalid: defaults
  }
}

/** One diagram of a project folder, without the registry (canvas check uses it as is). Null for an unknown diagram. */
export function describeDiagram(base: Pick<Project, 'id' | 'name' | 'root'> & { locked?: string }, diagramId = MAIN): Project | null {
  const dir = join(base.root, '.canvas')
  const shared = { ...base, dir, contextFile: join(dir, 'context.json'), rulesFile: join(dir, 'rules.json'), diagramId }
  if (diagramId === MAIN) {
    const c = canvasConfig(dir)
    const diagram = typeof c.diagram === 'string' ? c.diagram : 'diagram.excalidraw'
    return { ...shared, diagram: join(dir, diagram), notesFile: join(dir, 'notes.json'), animationFile: join(dir, 'animation.json'), historyDir: join(dir, 'history') }
  }
  const d = join(diagramsDir(shared), diagramId)
  if (!DIAGRAM_ID.test(diagramId) || !existsSync(d)) return null
  return { ...shared, contextFile: join(d, 'context.json'), diagram: join(d, 'diagram.excalidraw'), notesFile: join(d, 'notes.json'), animationFile: join(d, 'animation.json'), historyDir: join(d, 'history') }
}

/** One diagram of a project, as a runtime description; `.canvas/` is created on first use. Null for an unknown project or diagram. */
export function getProject(id: string, diagramId = MAIN): Project | null {
  const hit = built.get(`${id}/${diagramId}`)
  if (hit) return hit
  const e = entries.find((x) => x.id === id && (!visible || visible.has(id)))
  if (!e || !existsSync(e.path)) return null
  mkdirSync(join(e.path, '.canvas'), { recursive: true })
  const locked = prepare(join(e.path, '.canvas')).locked
  const p = describeDiagram({ id: e.id, name: e.name, root: e.path, ...(locked ? { locked } : {}) }, diagramId)
  if (p) built.set(`${id}/${diagramId}`, p)
  return p
}

/** Drop a deleted diagram's cached description. */
export const forgetDiagram = (id: string, diagramId: string) => built.delete(`${id}/${diagramId}`)

/** Reads the registry (~/.config/canvas/projects.json). */
export function loadRegistry() {
  try {
    const raw = JSON.parse(readFileSync(REGISTRY, 'utf8'))
    entries = (Array.isArray(raw) ? raw : []).filter((e) => typeof e?.id === 'string' && typeof e?.path === 'string').map((e) => ({ id: e.id, name: e.name ?? defaultName(e.path), path: e.path }))
  } catch {
    entries = []
  }
}

// ---------------------------------------------------------------- workspaces
/** The subfolder a new workspace is set up in: `<folder>/canvas/` holds the workspace's own diagrams (its `.canvas/`,
 *  `.mcp.json`, `CLAUDE.md`) and its projects, so the folder itself (a code repo) gets one new entry. */
export const WORKSPACE_DIR = 'canvas'
/** How deep below a workspace folder its projects are looked for (notes/work/proj-a is 2). */
const WORKSPACE_DEPTH = 3
const SKIP = new Set(['node_modules'])
const isDir = (p: string) => statSync(p, { throwIfNoEntry: false })?.isDirectory() ?? false
function isProject(dir: string) {
  return isDir(join(dir, '.canvas'))
}

/** The canvas projects (folders with a `.canvas/`) below `root`, sorted. A project's own subfolders are not searched, nor
 *  hidden folders, node_modules or symlinks. Lets one repo (a notebook) hold several projects, each with its own diagrams. */
export function findProjects(root: string): string[] {
  const out: string[] = []
  const walk = (dir: string, left: number) => {
    let list
    try {
      list = readdirSync(dir, { withFileTypes: true })
    } catch {
      return // unreadable: not ours
    }
    for (const e of list) {
      if (!e.isDirectory() || e.name.startsWith('.') || SKIP.has(e.name)) continue
      const sub = join(dir, e.name)
      if (isProject(sub)) out.push(sub)
      else if (left > 1) walk(sub, left - 1)
    }
  }
  walk(root, WORKSPACE_DEPTH)
  return out.sort()
}

/** `.canvas/projects.json` of a project: the projects in its subfolders, as `{ version, projects: [relative path] }`.
 *  Kept by New project, Add existing folder, `canvas init` and Remove, so a removed project stays removed after a restart;
 *  a project without one (made before it existed) has its subfolders searched instead. */
const SUBS = 'projects.json'
function listed(root: string): string[] | null {
  try {
    const raw = JSON.parse(readFileSync(join(root, '.canvas', SUBS), 'utf8'))
    if (!Array.isArray(raw?.projects)) return null
    const rel: string[] = raw.projects.filter((p: unknown): p is string => typeof p === 'string')
    return rel.map((p) => resolve(root, p)).filter((p) => p.startsWith(root + '/') && isDir(p))
  } catch {
    return null // none yet, or unreadable: search
  }
}
/** A project's subprojects: its list, else the subfolders set up with `canvas init` (see `classify`). */
const subprojects = (root: string, list = listed(root)) => list ?? findProjects(root).filter((p) => mcpId(p))

/** The project whose folder holds `dir` (the nearest, as deep as a workspace is searched): the one that lists it. */
function holder(dir: string): string | null {
  for (let i = 0, d = dirname(dir); i < WORKSPACE_DEPTH && d !== dirname(d); i++, d = dirname(d)) {
    if (isProject(d)) return d
  }
  return null
}

function relist(root: string, list: string[]) {
  const projects = [...new Set(list)].sort().map((p) => relative(root, p))
  writeAtomic(join(root, '.canvas', SUBS), JSON.stringify({ version: FORMAT, projects }, null, 2) + '\n')
}

/** Adds a project to the list of the project that holds its folder, if one does. */
function linkProject(dir: string) {
  const root = holder(dir)
  if (!root) return
  const list = listed(root)
  if (!list?.includes(dir)) relist(root, [...subprojects(root, list), dir])
}

/** Takes a project out of the list of the project that holds its folder; the folder is not touched. */
function unlinkProject(dir: string) {
  const root = holder(dir)
  if (!root) return
  const list = subprojects(root)
  if (list.includes(dir)) relist(root, list.filter((p) => p !== dir))
}

/** Where the list page's "New workspace" goes by default: the folder of workspaces this server was started for (`canvas`
 *  in a folder without `.canvas/`), or the one holding the workspace it was started in. */
const workspaces = new Set<string>()
export const listWorkspaces = () => [...workspaces]
export function addWorkspace(path: string) {
  let dir = expand(path.trim())
  // A workspace is a project (its own .canvas/, or one in <folder>/canvas/): new workspaces go next to it, not inside it,
  // where they would be its projects.
  if (basename(dir) === WORKSPACE_DIR && isProject(dir)) dir = dirname(dirname(dir))
  else if (isProject(dir)) dir = dirname(dir)
  else if (isProject(join(dir, WORKSPACE_DIR))) dir = dirname(dir)
  if (isDir(dir)) workspaces.add(dir)
}

/** The folder to add for `path`: its `canvas/` when that holds the workspace and the folder itself is not a project. */
export function projectFolder(path: string) {
  const dir = expand(path.trim())
  return !isProject(dir) && isProject(join(dir, WORKSPACE_DIR)) ? join(dir, WORKSPACE_DIR) : dir
}

/** What a folder holds for `canvas`: a project, a workspace (projects in its subfolders), or neither. A project can also be
 *  a workspace for its subprojects: the ones in its `.canvas/projects.json`, or without that list, subfolders set up with
 *  `canvas init` (a `.canvas/` and the canvas entry in `.mcp.json`). A bare `.canvas/` inside a project (a test fixture, a
 *  copy) is not one. The projects found below a folder bring their subprojects, so a folder whose workspace is in `canvas/`
 *  serves it and its projects. */
export function classify(dir: string): { workspace: string | null; projects: string[] } {
  if (isProject(dir)) {
    const subs = subprojects(dir)
    return { workspace: subs.length ? dir : null, projects: [dir, ...subs] }
  }
  const found = findProjects(dir).flatMap((p) => classify(p).projects)
  return { workspace: found.length ? dir : null, projects: found }
}

/** What this run is for: the folder given on the command line, else the current one. A folder with `.canvas/` is one
 *  project; one without is a workspace, and every project below it is served. A folder given that is neither is added as a
 *  new project (as before). Empty with --all and no folder. Exits when the current folder is neither. */
let started: ReturnType<typeof classify> | undefined
export const startPaths = () => (started ??= resolveStart())
function resolveStart(): ReturnType<typeof classify> {
  if (positional[0]) {
    const dir = expand(positional[0])
    if (!isDir(dir)) {
      console.error(`Not a folder: ${dir}. canvas --help lists the commands.`)
      process.exit(1)
    }
    const c = classify(dir)
    return c.projects.length ? c : { workspace: null, projects: [dir] }
  }
  if (ALL) return { workspace: null, projects: [] }
  const c = classify(process.cwd())
  if (!c.projects.length) {
    console.error(`No .canvas/ in ${process.cwd()} or in its subfolders. Run \`canvas init\` here (or \`canvas init <subfolder>\` for one project of several), give a folder (canvas <dir>), or use canvas --all to see every project.`)
    process.exit(1)
  }
  return c
}

/** Reads the registry and picks what to show: the projects of this run, or everything with --all. A project is added only that way or from the list page. */
export function loadProjects() {
  loadRegistry()
  const { workspace, projects } = startPaths()
  visible = ALL ? null : new Set()
  if (workspace) addWorkspace(workspace)
  for (const p of projects) addProject(p)
}

/** A new project folder for the list page's "New project" (or, with `workspace`, "New workspace": its `canvas/` subfolder):
 *  created when missing (the given folder's parent must exist, or be a project's `canvas/`, made with it), refused when it
 *  is already a canvas project. Returns the absolute path; the caller sets it up like `canvas init`. */
export function newProjectFolder(path: string, workspace = false): string {
  const given = path.trim()
  if (!given) throw new Error('Give the new project a folder.')
  const folder = expand(given)
  const dir = workspace ? join(folder, WORKSPACE_DIR) : folder
  for (const d of new Set([folder, dir])) {
    if (isProject(d)) throw new Error(`${d} is already a canvas project: use "Add existing folder" instead.`)
    if (existsSync(d) && !isDir(d)) throw new Error(`Not a folder: ${d}`)
  }
  if (isDir(dir)) return dir
  const parent = dirname(folder)
  const inWorkspace = basename(parent) === WORKSPACE_DIR && isProject(dirname(parent))
  if (!existsSync(parent) && !inWorkspace) throw new Error(`The parent folder does not exist: ${parent}`)
  mkdirSync(dir, { recursive: true })
  return dir
}

/** The workspace a listed project is in: the outermost listed project whose folder holds it. Null when it is one itself. */
export function workspaceOf(id: string): string | null {
  const list = shown()
  const p = list.find((e) => e.id === id)
  return (p && outermost(list, p)?.id) ?? null
}

/** Registry projects this run does not show. */
export const hiddenProjects = () => (visible ? entries.length - visible.size : 0)
