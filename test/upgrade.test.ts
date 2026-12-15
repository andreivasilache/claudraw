import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// canvas upgrade against a local repo with tags: nothing is installed (this checkout is a git clone, which is refused).

const here = dirname(fileURLToPath(import.meta.url))
const BIN = join(here, '..', 'bin', 'canvas.js')
const scratch = mkdtempSync(join(tmpdir(), 'canvas-upgrade-'))
const repo = join(scratch, 'repo')
const git = (...a: string[]) => execFileSync('git', a, { cwd: repo, stdio: 'ignore', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } })
execFileSync('git', ['init', '-q', repo])
writeFileSync(join(repo, 'f'), '1')
git('add', '.')
git('commit', '-qm', 'one')

process.env.CANVAS_UPDATE_REPO = repo
const { VERSION, pickTarget } = await import('../server/version.ts')
const [major, minor] = VERSION.split('.').map(Number)
const nextMinor = `${major}.${minor + 1}.0`
for (const t of ['v0.9.0', `v${VERSION}`, `v${nextMinor}`, `v${major + 1}.0.0`, 'nightly']) git('tag', t)

const env = { ...process.env, CANVAS_UPDATE_REPO: repo, CANVAS_PROJECTS: join(scratch, 'projects.json'), CANVAS_NO_UPDATE_CHECK: '1' }
const upgrade = (...a: string[]) => spawnSync(process.execPath, [BIN, 'upgrade', ...a], { encoding: 'utf8', env, cwd: scratch })

test('pickTarget: the newest tag, or the one asked for, and whether the major version changes', () => {
  const ls = ['v0.9.0', 'v1.1.0', 'v1.2.0', 'v2.0.0', 'nightly'].map((t) => `abc\trefs/tags/${t}`).join('\n')
  assert.deepEqual(pickTarget('1.1.0', ls), { tag: 'v2.0.0', change: 'newer', major: true })
  assert.deepEqual(pickTarget('1.1.0', ls, '1.2.0'), { tag: 'v1.2.0', change: 'newer', major: false })
  assert.deepEqual(pickTarget('1.1.0', ls, 'v1.1.0'), { tag: 'v1.1.0', change: 'same', major: false })
  assert.deepEqual(pickTarget('1.1.0', ls, '0.9.0'), { tag: 'v0.9.0', change: 'older', major: true })
  assert.match((pickTarget('1.1.0', ls, '1.3.0') as { error: string }).error, /no tag 1\.3\.0/)
  assert.match((pickTarget('1.1.0', ls, 'latest') as { error: string }).error, /not a version/)
  assert.match((pickTarget('1.1.0', '') as { error: string }).error, /no version tags/)
})

test('upgrade --check names the newer version and changes nothing', () => {
  let r = upgrade('--check')
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout.trim(), `claudraw ${VERSION} is installed; ${major + 1}.0.0 is available (canvas upgrade)`)
  r = upgrade('--check', '--to', VERSION)
  assert.equal(r.stdout.trim(), `claudraw ${VERSION} is installed, that version`)
  r = upgrade('--check', '--to', nextMinor)
  assert.match(r.stdout, new RegExp(`${nextMinor} is available \\(canvas upgrade --to ${nextMinor}\\)`))
})

test('upgrade refuses a git clone, a version that is not tagged and an unknown option', () => {
  let r = upgrade()
  assert.equal(r.status, 1)
  assert.match(r.stderr, /is a git clone .*git pull/)
  r = upgrade('--to', '7.7.7')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /no tag 7\.7\.7/)
  r = upgrade('--to')
  assert.match(r.stderr, /--to needs a version/)
  r = upgrade('--force')
  assert.match(r.stderr, /unknown option --force/)
})

test('upgrade says so when the repo cannot be read', () => {
  const r = spawnSync(process.execPath, [BIN, 'upgrade', '--check'], { encoding: 'utf8', env: { ...env, CANVAS_UPDATE_REPO: join(scratch, 'missing') }, cwd: scratch })
  assert.equal(r.status, 1)
  assert.match(r.stderr, /could not read the versions/)
})
