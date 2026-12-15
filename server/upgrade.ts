// canvas upgrade [dir] [--to X.Y.Z] [--all] [--check] [--yes]
//   Installs the newest tagged version (or --to's) with `npm i -g`, then refreshes the CLAUDE.md section and .mcp.json of the
//   project in dir (every project of a workspace; every registered one with --all) by running the new version's
//   `canvas init --update`. Never touches .canvas/: the new version upgrades the data itself when it first opens a project,
//   keeping a backup. A running canvas is not stopped (the agent panel lives in it); it is named, to be restarted.
//   --check only says whether a newer version exists.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { PORT, classify, listProjects, loadRegistry } from './config.ts'
import { mcpPort } from './setup.ts'
import { REPO, VERSION, pickTarget, remoteTags } from './version.ts'

const args = process.argv.slice(2)
const iTo = args.indexOf('--to')
const to = iTo >= 0 ? args[iTo + 1] : undefined
const known = ['--to', '--all', '--check', '--yes', '--port']
const unknown = args.filter((a) => a.startsWith('--') && !known.includes(a))
const iPort = args.indexOf('--port')
const positional = args.filter((a, i) => !a.startsWith('--') && (iTo < 0 || i !== iTo + 1) && (iPort < 0 || i !== iPort + 1))
const all = args.includes('--all')

function fail(msg: string): never {
  console.error(`canvas upgrade: ${msg}`)
  process.exit(1)
}

if (unknown.length) fail(`unknown option ${unknown[0]} (usage: canvas upgrade [dir] [--to X.Y.Z] [--all] [--check] [--yes])`)
if (iTo >= 0 && (!to || to.startsWith('--'))) fail('--to needs a version, such as 1.2.0')

const pkg = fileURLToPath(new URL('..', import.meta.url))
const npm = (a: string[], inherit = false) => spawnSync('npm', a, { encoding: 'utf8', stdio: inherit ? 'inherit' : 'pipe', shell: process.platform === 'win32' })

const lsRemote = await remoteTags(15000).catch((e) => fail(`could not read the versions from ${REPO} (${String(e?.message ?? e).trim()})`))
const target = pickTarget(VERSION, lsRemote, to)
if ('error' in target) fail(target.error)
const version = target.tag.replace(/^v/, '')

if (args.includes('--check')) {
  const news = { same: to ? 'that version' : 'the newest version', newer: `${version} is available (canvas upgrade${to ? ` --to ${version}` : ''})`, older: `${version} is older` }
  console.log(`claudraw ${VERSION} is installed${target.change === 'same' ? `, ${news.same}` : `; ${news[target.change]}`}`)
  process.exit(0)
}

// Only the global npm install is replaced here; a clone (npm link) or a local install is updated the way it was made.
if (existsSync(join(pkg, '.git'))) fail(`this claudraw is a git clone (${pkg}): update it there with git pull && npm install, then run canvas init --update in your projects`)
const globalRoot = npm(['root', '-g']).stdout?.trim()
const real = (p: string) => (existsSync(p) ? realpathSync(p) : p)
/** npm prints a folder name that looks like an id as ***, so there it matches any one folder name. */
const same = (shown: string, dir: string) => new RegExp(`^${shown.split('***').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/\\\\]+')}$`).test(dir)
const here = [resolve(pkg), real(pkg)]
if (!globalRoot || ![globalRoot, real(globalRoot)].some((g) => here.some((h) => same(join(g, 'claudraw'), h)))) fail(`this claudraw (${pkg}) is not the global npm install; update it the way it was installed`)

if (target.change === 'same') console.log(`claudraw ${VERSION} is already installed; refreshing the projects only`)
else {
  if (target.major) {
    const what = `${VERSION} → ${version} is a major version change: a project opened by ${version} may be upgraded to a data format that ${target.change === 'newer' ? VERSION : 'newer versions'} cannot read (a backup is kept in .canvas/.backup-*/).`
    if (!args.includes('--yes')) {
      if (!process.stdin.isTTY) fail(`${what} Run again with --yes to go ahead.`)
      const rl = createInterface({ input: process.stdin, output: process.stdout })
      const answer = await rl.question(`${what}\nInstall ${version}? [y/N] `)
      rl.close()
      if (!/^y(es)?$/i.test(answer.trim())) fail('nothing was changed')
    } else console.log(what)
  }
  const spec = `${/^(https?|ssh|file):/.test(REPO) ? 'git+' : ''}${REPO}#${target.tag}`
  console.log(`Installing claudraw ${version} (npm i -g ${spec})`)
  if (npm(['i', '-g', spec], true).status !== 0) fail(`npm could not install ${version}; claudraw ${VERSION} is still installed`)
}

// The projects to refresh, with the new version's own `canvas init --update` (a new process, so the new code runs).
loadRegistry()
const roots = all ? listProjects().filter((p) => p.exists && p.hasCanvas).map((p) => p.path) : classify(resolve(positional[0] ?? '.')).projects
if (!roots.length) console.log(`No canvas project in ${resolve(positional[0] ?? '.')}: run canvas upgrade in a project (or a workspace), or with --all, to refresh its CLAUDE.md section and .mcp.json.`)
let failed = 0
for (const root of roots) {
  const r = spawnSync(process.execPath, [join(pkg, 'bin', 'canvas.js'), 'init', root, '--update'], { stdio: 'inherit' })
  if (r.status !== 0) failed++
}

// A canvas that is running still serves the code it started with.
const installed: string = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).version
const ports = new Set([PORT, ...roots.map((r) => mcpPort(r)).filter((p): p is number => !!p)])
for (const port of ports) {
  const info = await fetch(`http://127.0.0.1:${port}/api/version`, { signal: AbortSignal.timeout(1500) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  if (typeof info?.version === 'string' && info.version !== installed) {
    console.log(`\nCanvas ${info.version} is still running on port ${port}. Restart it (Ctrl-C, then canvas) to use ${installed}; the agent panel closes with it.`)
  }
}
if (failed) fail(`${failed} of ${roots.length} project${roots.length > 1 ? 's' : ''} could not be refreshed (see above)`)
console.log(`\nclaudraw ${installed} is installed${roots.length ? `; ${roots.length} project${roots.length > 1 ? 's' : ''} refreshed` : ''}.`)
