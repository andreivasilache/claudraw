import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

// The registry path is read when config.ts loads, so point it at a throwaway file first.
const scratch = mkdtempSync(join(tmpdir(), 'canvas-context-'))
process.env.CANVAS_PROJECTS = join(scratch, 'projects.json')

const { addProject, getProject } = await import('../server/config.ts')
const { runIn } = await import('../server/project.ts')
const { addLegendColor, contextIssues, getContext, problems, renderContext, sanitize, setContext, updateContext, watchContext, unwatchContext } = await import('../server/context.ts')
const { suggestLegend } = await import('../server/legend.ts')
const { PALETTE } = await import('../server/palette.ts')

function open(name: string) {
  const root = mkdtempSync(join(scratch, `${name}-`))
  mkdirSync(join(root, '.canvas'))
  const p = getProject(addProject(root, name).id)!
  return { p, file: join(root, '.canvas', 'context.json') }
}
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 50))
  assert.ok(ok(), 'timed out')
}

test('legend colours are palette names in any case or their hex; the rest is reported, not dropped silently', () => {
  const raw = { style: { legend: [{ color: 'Blue', meaning: 'a' }, { color: PALETTE.green[1], meaning: 'b' }, { color: '#123456', meaning: 'c' }, { color: 'blue', meaning: 'd' }] }, legendRules: 'x' }
  assert.deepEqual(sanitize(raw).style.legend, [{ color: 'blue', meaning: 'a' }, { color: 'green', meaning: 'b' }])
  const found = problems(raw).join('\n')
  assert.match(found, /legendRules/)
  assert.match(found, /"#123456" is not a palette colour/)
  assert.match(found, /blue is listed twice/)
  assert.deepEqual(problems(sanitize({})), [])
})

test('set_context saves the legend, arrow conventions and uncoloured text, and get_context returns them', async () => {
  const { p, file } = open('set')
  await runIn(p, async () => {
    await updateContext({ legend: [{ color: 'orange', meaning: 'services we own' }], arrowLegend: 'solid = write, dashed = read', uncoloured: 'tables', about: 'DB schema' })
    const c = getContext()
    assert.deepEqual(c.style.legend, [{ color: 'orange', meaning: 'services we own' }])
    assert.equal(c.style.arrowLegend, 'solid = write, dashed = read')
    assert.equal(c.style.uncoloured, 'tables')
    assert.equal(c.diagrams, 'DB schema')
    assert.equal(c.style.spacing, 'normal') // untouched fields keep their value
    const text = renderContext()
    assert.match(text, /orange = services we own/)
    assert.match(text, /Left uncoloured: tables/)
    assert.match(text, /Arrows: solid = write, dashed = read/)

    await assert.rejects(updateContext({ legend: [{ color: 'teal', meaning: 'x' }] }), /Context not saved: legend colour "teal" is not a palette colour/)
    assert.equal(getContext().style.legend[0].color, 'orange')

    assert.equal(await addLegendColor('#1971c2', 'external APIs'), 'Legend: added blue = "external APIs".')
    assert.match(await addLegendColor('blue', 'third-party APIs'), /now means "third-party APIs"/)
    await assert.rejects(addLegendColor('pink', 'x'), /Unknown colour "pink"/)
  })
  assert.deepEqual(read(file).style.legend.map((l: any) => l.color), ['orange', 'blue'])
  assert.equal(read(file).style.arrowLegend, 'solid = write, dashed = read')
})

test('context.json edited outside the canvas is taken in, and what cannot be used is reported', async () => {
  const { p, file } = open('watch')
  watchContext(p)
  try {
    await runIn(p, () => setContext({ rules: '', style: {}, diagrams: 'before' }))
    writeFileSync(file, JSON.stringify({ version: 1, diagrams: 'edited in an editor', style: { legend: [{ color: 'red', meaning: 'hot path' }, { color: '#abcdef', meaning: 'odd' }] }, legendRules: 'arrows follow the source' }))
    await runIn(p, () => until(() => getContext().diagrams === 'edited in an editor'))
    await runIn(p, async () => {
      assert.deepEqual(getContext().style.legend, [{ color: 'red', meaning: 'hot path' }])
      assert.equal(contextIssues().length, 2)
      assert.match(renderContext(), /Not used from context.json[\s\S]*legendRules/)
      // A save from the canvas writes a clean file and clears the report; the watcher sees its own write as no change.
      await updateContext({ arrowLegend: 'arrows follow the source' })
      assert.deepEqual(contextIssues(), [])
    })
    await new Promise((r) => setTimeout(r, 300))
    await runIn(p, async () => {
      assert.deepEqual(contextIssues(), [])
      assert.equal(getContext().style.arrowLegend, 'arrows follow the source')
    })
    assert.equal(read(file).legendRules, undefined)
  } finally {
    unwatchContext(p)
  }
})

test('suggest_legend lists the colours in use against the legend, and how arrows are drawn', () => {
  const box = (id: string, text: string, stroke: string, bg = 'transparent') => [
    { id, type: 'rectangle', x: 0, y: 0, width: 100, height: 50, strokeColor: stroke, backgroundColor: bg },
    { id: `${id}_t`, type: 'text', containerId: id, text, x: 0, y: 0, width: 50, height: 20 },
  ]
  const arrow = (id: string, from: string, to: string, stroke: string, strokeStyle = 'solid') => ({ id, type: 'arrow', x: 0, y: 0, width: 10, height: 10, strokeColor: stroke, strokeStyle, startBinding: { elementId: from }, endBinding: { elementId: to } })
  const blue = PALETTE.blue[0]
  const scene = {
    type: 'excalidraw',
    version: 2,
    source: 'canvas',
    appState: {},
    files: {},
    elements: [...box('a', 'API', blue, PALETTE.blue[1]), ...box('b', 'Worker', blue), ...box('c', 'users', '#1e1e1e'), ...box('d', 'Billing', PALETTE.green[0]), arrow('x', 'a', 'c', blue), arrow('y', 'b', 'c', blue, 'dashed')],
  }
  const out = suggestLegend(scene as any, { legend: [{ color: 'green', meaning: 'paid' }], arrowLegend: '', uncoloured: '' })
  assert.match(out, /- blue: 2 box\(es\), e\.g\. "API", "Worker" — NOT in the legend/)
  assert.match(out, /- green: 1 box\(es\), e\.g\. "Billing" — in the legend: "paid"/)
  assert.match(out, /- uncoloured: 1 box\(es\), e\.g\. "users"/)
  assert.match(out, /2 of 2 coloured arrow\(s\) have the colour of the box they start from/)
  assert.match(out, /- dashed: 1, e\.g\. "Worker" → "users"/)
  assert.match(out, /set_context\(\{"legend":\[\{"color":"blue","meaning":"<what these boxes have in common>"\},\{"color":"green","meaning":"paid"\}\],"uncoloured":"<what the uncoloured boxes are>","arrowLegend":"arrow colour = the source box's colour; solid = <what they have in common>, dashed = <what they have in common>"\}\)/)
})
