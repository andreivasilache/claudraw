import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'))
/** The installed version, from package.json. */
export const VERSION: string = pkg.version

/** Where versions come from: the tags of this git repo (`CANVAS_UPDATE_REPO` points elsewhere, for tests). */
export const REPO: string = process.env.CANVAS_UPDATE_REPO ?? 'https://github.com/andreivasilache/claudraw.git'
const TTL = 6 * 60 * 60 * 1000

const parse = (v: string) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim())?.slice(1).map(Number)

/** > 0 when a is newer than b (plain MAJOR.MINOR.PATCH, with or without a leading v); null when either is not a version. */
export function compare(a: string, b: string): number | null {
  const x = parse(a)
  const y = parse(b)
  if (!x || !y) return null
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}

/** The version tag names in `git ls-remote --tags --refs` output. */
const versionTags = (lsRemote: string) => lsRemote.split('\n').map((l) => /refs\/tags\/(\S+)$/.exec(l.trim())?.[1]).filter((t): t is string => !!t && !!parse(t))

/** The newest version among the tag names of `git ls-remote --tags --refs` output. */
export function newestTag(lsRemote: string): string | null {
  return versionTags(lsRemote).sort((a, b) => compare(b, a)!)[0] ?? null
}

/** The `git ls-remote --tags --refs` output of the repo; no prompts, rejects on any git error or after `timeout` ms. */
export function remoteTags(timeout = 4000): Promise<string> {
  return new Promise((ok, fail) => {
    execFile('git', ['ls-remote', '--tags', '--refs', REPO], { timeout, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, out) => (err ? fail(err) : ok(out)))
  })
}

export type Target = { tag: string; change: 'same' | 'newer' | 'older'; major: boolean } | { error: string }

/** What `canvas upgrade` installs: the tag `to` (with or without the v) when given and in the repo, else the newest one.
 *  `major` when the first number changes, so the user is asked first (the data format may change with it). */
export function pickTarget(current: string, lsRemote: string, to?: string): Target {
  let tag: string | null
  if (to) {
    if (!parse(to)) return { error: `${to} is not a version (use X.Y.Z or vX.Y.Z)` }
    tag = versionTags(lsRemote).find((t) => compare(t, to) === 0) ?? null
    if (!tag) return { error: `there is no tag ${to} in ${REPO}` }
  } else if (!(tag = newestTag(lsRemote))) return { error: `no version tags in ${REPO}` }
  const c = compare(tag, current) ?? 1
  return { tag, change: c > 0 ? 'newer' : c < 0 ? 'older' : 'same', major: parse(tag)![0] !== parse(current)?.[0] }
}

let latest: { at: number; tag: string | null } | null = null
let asking = false

/** The newest tag in the repo, when one is known. Never waits: the first call starts a check in the background (a few seconds
 *  at most, no prompts, silent on any error) and answers with what the previous check found, or null. */
export function latestTag(): string | null {
  if (process.env.CANVAS_NO_UPDATE_CHECK) return null
  if (!asking && (!latest || Date.now() - latest.at > TTL)) {
    asking = true
    remoteTags().then(newestTag, () => null).then((tag) => {
      asking = false
      latest = { at: Date.now(), tag }
    })
  }
  return latest?.tag ?? null
}

/** What the project list shows: the installed version and, if the repo has a newer tag, that one. */
export function versionInfo() {
  const tag = latestTag()
  return { version: VERSION, ...(tag && (compare(tag, VERSION) ?? 0) > 0 ? { latest: tag.replace(/^v/, '') } : {}) }
}

/** The version of the canvas running on this machine's port, or null when none answers there. */
export async function runningVersion(port: number): Promise<string | null> {
  const info = await fetch(`http://127.0.0.1:${port}/api/version`, { signal: AbortSignal.timeout(1500) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  return typeof info?.version === 'string' ? info.version : null
}
