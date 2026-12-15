// canvas check [dir]
//   Exits 1 when the readable copy of the diagrams (docs/claudraw-diagrams by default, see mirror.ts) is behind .canvas/:
//   a diagram's Markdown that would read differently now, or a picture that is missing or older than its diagram. For a
//   pre-commit hook or CI. Reads only; to bring the copy up to date, start canvas and open the canvas page. In a workspace
//   (a folder whose subfolders are projects, or a project with subprojects) every project is checked.
import { existsSync, readFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { MAIN, classify, describeDiagram } from './config.ts'
import { listDiagrams } from './diagrams.ts'
import { mirrorDir, readManifest, renderOne } from './mirror.ts'
import { runIn } from './project.ts'

const at = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '.')
const { workspace, projects } = classify(at)
if (!projects.length) {
  console.error(`canvas check: no .canvas/ in ${at} or in its subfolders`)
  process.exit(1)
}

/** One project's copy folder and what is behind in it; null when its copy is turned off. */
async function check(root: string): Promise<{ dir: string; problems: string[] } | null> {
  const base = { id: 'check', name: basename(root), root }
  const main = describeDiagram(base, MAIN)!
  const dir = mirrorDir(main)
  if (!dir) return null
  const m = await readManifest(main)
  const problems: string[] = []
  for (const d of await runIn(main, listDiagrams)) {
    const dp = describeDiagram(base, d.id)
    if (!dp) continue
    const entry = m.diagrams[d.id]
    if (!entry) {
      problems.push(`${d.name}: no readable copy yet`)
      continue
    }
    const r = await renderOne(dp, d, entry.base, entry.image, dir)
    const file = join(dir, `${entry.base}.md`)
    if (!existsSync(file) || readFileSync(file, 'utf8') !== r.md + '\n') problems.push(`${d.name}: ${relative(root, file)} is out of date`)
    if (!r.empty && r.picture !== 'current') problems.push(`${d.name}: the picture ${r.picture === 'none' ? 'is missing' : 'is older than the diagram'}`)
  }
  return { dir, problems }
}

let failed = false
const results = await Promise.all(projects.map(check))
for (const [i, root] of projects.entries()) {
  // In a workspace each line names the project; a single project keeps the plain messages.
  const where = workspace ? `${relative(workspace, root) || basename(root)}: ` : ''
  const r = results[i]
  if (!r) console.log(`canvas check: ${where}the readable copy is turned off ("mirror": false in .canvas/canvas.config.json)`)
  else if (r.problems.length) {
    failed = true
    console.error(`canvas check: ${where}the readable copy in ${relative(root, r.dir)}/ is behind the diagrams:\n${r.problems.map((p) => `  - ${p}`).join('\n')}\nStart canvas in this project and open its canvas page: it updates the copy within a few seconds.`)
  } else console.log(`canvas check: ${where}${relative(root, r.dir)}/ is up to date`)
}
if (failed) process.exit(1)
