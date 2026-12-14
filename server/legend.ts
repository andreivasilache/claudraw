import { PALETTE, paletteName } from './palette.ts'
import { type El, type Scene, find, isNode, plainText } from './scene.ts'
import type { Style } from './context.ts'

// suggest_legend: what the colours and arrow styles on the canvas are, as a starting point for the colour legend.
// It only counts and lists; what a colour means is for Claude to read from the boxes (or ask the user), not to guess here.

const BOXES = new Set(['rectangle', 'ellipse', 'diamond', 'frame', 'magicframe'])
const UNCOLOURED = 'uncoloured'

/** A box's colour: its palette name (stroke first, then fill), the hex of a colour outside the palette, or uncoloured. */
function colourOf(e: El) {
  const named = paletteName(e.strokeColor) ?? paletteName(e.backgroundColor)
  if (named) return named
  const bg = String(e.backgroundColor ?? 'transparent').toLowerCase()
  return bg !== 'transparent' && bg !== '#ffffff' ? bg : UNCOLOURED
}
/** An arrow's colour: a palette name, or uncoloured for the default dark stroke. */
const arrowColour = (e: El) => paletteName(e.strokeColor) ?? (/^#(1e1e1e|000000|000)$/i.test(e.strokeColor ?? '') ? UNCOLOURED : String(e.strokeColor))

const quote = (s: Scene, e: El | undefined) => (e ? `"${plainText(s, e).slice(0, 40) || e.id}"` : '?')
const sample = (s: Scene, list: El[], n = 4) => list.slice(0, n).map((e) => quote(s, e)).join(', ') + (list.length > n ? ', …' : '')
const group = <T>(list: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>()
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x])
  return [...m].sort((a, b) => b[1].length - a[1].length)
}
const arrowText = (s: Scene, a: El) => {
  const from = a.startBinding?.elementId ? find(s, a.startBinding.elementId) : undefined
  const to = a.endBinding?.elementId ? find(s, a.endBinding.elementId) : undefined
  const label = s.elements.find((t) => !t.isDeleted && t.type === 'text' && t.containerId === a.id)?.text
  return `${quote(s, from)} → ${quote(s, to)}${label ? ` (${JSON.stringify(String(label).replace(/\s+/g, ' ').slice(0, 30))})` : ''}`
}

/** The colours and arrow styles the diagram uses, set against the current legend, ending with a set_context call to fill in. */
export function suggestLegend(s: Scene, style: Pick<Style, 'legend' | 'arrowLegend' | 'uncoloured'>) {
  const boxes = s.elements.filter((e) => isNode(e) && BOXES.has(e.type))
  const arrows = s.elements.filter((e) => !e.isDeleted && e.type === 'arrow')
  if (!boxes.length && !arrows.length) return 'The diagram is empty: there is nothing to build a legend from.'
  const meaning = new Map(style.legend.map((l) => [l.color, l.meaning]))
  const out = [`The diagram has ${boxes.length} box(es) and ${arrows.length} arrow(s).`, '', 'Box colours:']

  const byColour = group(boxes, colourOf)
  for (const [c, list] of byColour) {
    const where = c === UNCOLOURED ? '' : PALETTE[c] ? (meaning.has(c) ? ` — in the legend: "${meaning.get(c) || '(unnamed)'}"` : ' — NOT in the legend') : ' — not a palette colour: the legend cannot name it; recolour these boxes with a palette colour (update_nodes) or leave them out'
    out.push(`- ${c}: ${list.length} box(es), e.g. ${sample(s, list)}${where}`)
  }
  const unused = style.legend.filter((l) => !byColour.some(([c]) => c === l.color))
  if (unused.length) out.push(`- In the legend but on no box: ${unused.map((l) => `${l.color} = "${l.meaning}"`).join('; ')}`)

  const arrowLines: string[] = []
  if (arrows.length) {
    out.push('', 'Arrows:')
    for (const [c, list] of group(arrows, arrowColour)) out.push(`- ${c}: ${list.length}, e.g. ${list.slice(0, 3).map((a) => arrowText(s, a)).join('; ')}`)
    const coloured = arrows.filter((a) => arrowColour(a) !== UNCOLOURED)
    const asSource = coloured.filter((a) => {
      const from = a.startBinding?.elementId ? find(s, a.startBinding.elementId) : undefined
      return from && colourOf(from) === arrowColour(a)
    })
    if (coloured.length) {
      out.push(`- ${asSource.length} of ${coloured.length} coloured arrow(s) have the colour of the box they start from.`)
      if (asSource.length >= Math.max(2, coloured.length * 0.8)) arrowLines.push("arrow colour = the source box's colour")
    }
    const byLine = group(arrows, (a) => String(a.strokeStyle ?? 'solid'))
    for (const [line, list] of byLine) out.push(`- ${line}: ${list.length}, e.g. ${list.slice(0, 3).map((a) => arrowText(s, a)).join('; ')}`)
    if (byLine.length > 1) arrowLines.push(byLine.map(([line]) => `${line} = <what they have in common>`).join(', '))
  }

  // The call to make once the meanings are known: existing meanings stay, the rest are left for Claude to fill in.
  const legend = byColour.filter(([c]) => PALETTE[c]).map(([c]) => ({ color: c, meaning: meaning.get(c) || '<what these boxes have in common>' }))
  const uncoloured = byColour.find(([c]) => c === UNCOLOURED)
  const call = {
    legend,
    ...(uncoloured && legend.length ? { uncoloured: style.uncoloured || '<what the uncoloured boxes are>' } : {}),
    ...(arrowLines.length || style.arrowLegend ? { arrowLegend: style.arrowLegend || arrowLines.join('; ') } : {}),
  }
  out.push(
    '',
    legend.length ? 'Suggested legend (replace each <…> with what the example boxes share; ask the user when it is not clear from them):' : 'No box uses a palette colour, so there is nothing to put in a colour legend.',
    ...(legend.length || call.arrowLegend ? [`set_context(${JSON.stringify(call)})`] : []),
    'Saving it changes the user\'s Context tab: show them the legend and save it when they agree (or when they asked for it).',
  )
  return out.join('\n')
}
