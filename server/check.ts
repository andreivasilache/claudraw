// canvas check [dir]
//   Exits 1 when the readable copy of the diagrams (docs/claudraw-diagrams by default, see mirror.ts) is behind .canvas/:
//   a diagram's Markdown that would read differently now, or a picture that is missing or older than its diagram. For a
//   pre-commit hook or CI. Reads only; to bring the copy up to date, start canvas and open the canvas page.
import { existsSync, readFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { MAIN, describeDiagram } from './config.ts'
import { listDiagrams } from './diagrams.ts'
import { mirrorDir, readManifest, renderOne } from './mirror.ts'
import { runIn } from './project.ts'

const root = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '.')
if (!existsSync(join(root, '.canvas'))) {
  console.error(`canvas check: no .canvas/ in ${root}`)
  process.exit(1)
}
const base = { id: 'check', name: basename(root), root }
const main = describeDiagram(base, MAIN)!
const dir = mirrorDir(main)
if (!dir) {
  console.log('canvas check: the readable copy is turned off ("mirror": false in .canvas/canvas.config.json)')
  process.exit(0)
}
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
if (problems.length) {
  console.error(`canvas check: the readable copy in ${relative(root, dir)}/ is behind the diagrams:\n${problems.map((p) => `  - ${p}`).join('\n')}\nStart canvas in this project and open its canvas page: it updates the copy within a few seconds.`)
  process.exit(1)
}
console.log(`canvas check: ${relative(root, dir)}/ is up to date`)
