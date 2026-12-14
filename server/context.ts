import { existsSync, readFileSync, watch, type FSWatcher } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { cur, perDiagram, perProject, runIn, type Project } from './project.ts'
import { COLORS, paletteName } from './palette.ts'
import { FORMAT } from './migrate.ts'
import { writeJson } from './store.ts'
import { broadcast, emit } from './events.ts'
import { changed } from './changes.ts'

// The user's context, edited in the Context tab. Per diagram: how it should look (applied by the drawing tools and told
// to Claude) and what it is about (main: .canvas/context.json, others: .canvas/diagrams/<id>/context.json).
// Per project: the rules for how Claude works with the user (.canvas/rules.json).

export const SPACING = ['compact', 'normal', 'spacious'] as const
export const TEXT_SIZES = ['small', 'medium', 'large'] as const
export const CORNERS = ['rounded', 'sharp'] as const
export const LOOKS = ['sketchy', 'clean'] as const
export const ARROWS = ['sharp', 'curved', 'elbow'] as const
export const FONTS = ['match', 'hand', 'clean', 'code'] as const
/** How column, group and header boxes stand apart from the boxes inside them. */
export const CONTAINERS = ['fill', 'plain'] as const
/** How much a box says: `short` a title only, `explain` a title with a sentence or two under it, `auto` the second for
 *  diagrams that explain a topic and the first for schedules, flows and lists. */
export const DETAILS = ['auto', 'short', 'explain'] as const

export const LAYOUTS = ['timeline', 'columns', 'grid', 'flow', 'tree', 'sequence', 'cycle', 'quadrant', 'mindmap'] as const
export type Layout = (typeof LAYOUTS)[number]

export type Style = {
  /** What each colour means; Claude colours only what is named here. */
  legend: { color: string; meaning: string }[]
  /** How the arrows read, e.g. "arrow colour = the source box's colour; solid = write, dashed = read". */
  arrowLegend: string
  /** What stays uncoloured, e.g. "tables". */
  uncoloured: string
  spacing: (typeof SPACING)[number]
  textSize: (typeof TEXT_SIZES)[number]
  corners: (typeof CORNERS)[number]
  look: (typeof LOOKS)[number]
  /** Arrow type, as in Excalidraw's Arrow type picker. */
  arrows: (typeof ARROWS)[number]
  /** `match` copies the font already used on the canvas. */
  font: (typeof FONTS)[number]
  /** `fill`: containers and headers get a light neutral background, no outline and a larger title; `plain`: drawn like any box. */
  containers: (typeof CONTAINERS)[number]
  detail: (typeof DETAILS)[number]
  /** Off by default: when on, box text is held to `maxWords` words. */
  limitWords: boolean
  maxWords: number
}
export type Context = {
  /** How Claude should work with the user; shared by every diagram of the project (.canvas/rules.json). */
  rules: string
  style: Style
  /** About this diagram: what it is for, who reads it, its terms and conventions. */
  diagrams: string
  /** How the first drawing was laid out; once set, a new drawing on the empty diagram does not ask how it should look. */
  layout?: Layout
}

export const MAX_TEXT = 8000
/** Longest legend meaning, and longest arrow convention / uncoloured text. */
export const MAX_MEANING = 120
export const MAX_NOTE = 500

const defaults = (): Context => ({
  rules: '',
  style: { legend: [], arrowLegend: '', uncoloured: '', spacing: 'normal', textSize: 'medium', corners: 'rounded', look: 'sketchy', arrows: 'elbow', font: 'match', containers: 'fill', detail: 'auto', limitWords: false, maxWords: 6 },
  diagrams: '',
})

const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => list.find((x) => x === v) ?? fallback
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

/** Older contexts had a separate "What this diagram will contain" field: fold it into About, dropping the text that
 *  learnFromFirstDrawing used to generate (a box count and a list of box titles), which said nothing the canvas does not. */
const GENERATED = /^(Started as a drawing of \d+ boxes\.|First drawn: [\s\S]*)$/
function about(raw: any) {
  const kept = (v: unknown) => (typeof v === 'string' && !GENERATED.test(v.trim()) ? v : '')
  const own = kept(raw?.diagrams)
  const old = kept(raw?.content).trim()
  return (old ? [own.trim(), old].filter(Boolean).join('\n\n') : own).slice(0, MAX_TEXT)
}

/** Anything in, a valid Context out: unknown values fall back to the defaults. */
export function sanitize(raw: any): Context {
  const d = defaults()
  const s = raw?.style ?? {}
  const words = Math.round(Number(s.maxWords))
  return {
    rules: text(raw?.rules, MAX_TEXT),
    style: {
      legend: (Array.isArray(s.legend) ? s.legend : [])
        .map((l: any) => ({ color: paletteName(l?.color), meaning: text(l?.meaning, MAX_MEANING) }))
        .filter((l: any, i: number, all: any[]) => l.color && all.findIndex((x) => x.color === l.color) === i),
      arrowLegend: text(s.arrowLegend, MAX_NOTE),
      uncoloured: text(s.uncoloured, MAX_NOTE),
      spacing: pick(SPACING, s.spacing, d.style.spacing),
      textSize: pick(TEXT_SIZES, s.textSize, d.style.textSize),
      corners: pick(CORNERS, s.corners, d.style.corners),
      containers: pick(CONTAINERS, s.containers, d.style.containers),
      look: pick(LOOKS, s.look, d.style.look),
      arrows: pick(ARROWS, s.arrows, d.style.arrows),
      font: pick(FONTS, s.font, d.style.font),
      detail: pick(DETAILS, s.detail, d.style.detail),
      limitWords: s.limitWords === true,
      maxWords: words >= 1 && words <= 30 ? words : d.style.maxWords,
    },
    diagrams: about(raw),
    ...(LAYOUTS.includes(raw?.layout) ? { layout: raw.layout as Layout } : {}),
  }
}

const TOP = new Set(['version', 'rules', 'style', 'diagrams', 'content', 'layout'])
const CHOICES: [keyof Style, readonly string[]][] = [['spacing', SPACING], ['textSize', TEXT_SIZES], ['corners', CORNERS], ['look', LOOKS], ['arrows', ARROWS], ['font', FONTS], ['containers', CONTAINERS], ['detail', DETAILS]]

/** What sanitize() would drop, cut or replace in `raw`, in words; empty when it keeps everything. Shown when context.json
 *  was edited outside the canvas, and turned into an error by set_context, so nothing is lost without a word. */
export function problems(raw: any): string[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return ['it is not a JSON object']
  const out: string[] = []
  const s = raw.style ?? {}
  const known = Object.keys(defaults().style)
  const unknown = [...Object.keys(raw).filter((k) => !TOP.has(k)), ...Object.keys(s).filter((k) => !known.includes(k)).map((k) => `style.${k}`)]
  if (unknown.length) out.push(`unknown field${unknown.length > 1 ? 's' : ''} ${unknown.join(', ')} (the canvas has no place for ${unknown.length > 1 ? 'them' : 'it'}: put arrow conventions in style.arrowLegend, what stays uncoloured in style.uncoloured)`)
  if (s.legend !== undefined && !Array.isArray(s.legend)) out.push('style.legend is not a list of { color, meaning }')
  const seen = new Set<string>()
  for (const l of Array.isArray(s.legend) ? s.legend : []) {
    const name = paletteName(l?.color)
    if (!name) out.push(`legend colour ${JSON.stringify(l?.color ?? null)} is not a palette colour (${COLORS.join(', ')}, or the hex of one of them)`)
    else if (seen.has(name)) out.push(`legend colour ${name} is listed twice (only the first is kept)`)
    else seen.add(name)
    if (typeof l?.meaning === 'string' && l.meaning.length > MAX_MEANING) out.push(`the meaning of ${name ?? 'a legend colour'} is longer than ${MAX_MEANING} characters`)
  }
  for (const [k, list] of CHOICES) if (s[k] !== undefined && !list.includes(s[k])) out.push(`style.${k} ${JSON.stringify(s[k])} is not one of ${list.join(', ')}`)
  if (s.limitWords !== undefined && typeof s.limitWords !== 'boolean') out.push('style.limitWords is not true or false')
  if (s.maxWords !== undefined && !(Number.isInteger(s.maxWords) && s.maxWords >= 1 && s.maxWords <= 30)) out.push('style.maxWords is not a whole number from 1 to 30')
  if (raw.layout !== undefined && !LAYOUTS.includes(raw.layout)) out.push(`layout ${JSON.stringify(raw.layout)} is not one of ${LAYOUTS.join(', ')}`)
  for (const [k, v, max] of [['rules', raw.rules, MAX_TEXT], ['diagrams', raw.diagrams, MAX_TEXT], ['style.arrowLegend', s.arrowLegend, MAX_NOTE], ['style.uncoloured', s.uncoloured, MAX_NOTE]] as const) {
    if (v !== undefined && typeof v !== 'string') out.push(`${k} is not text`)
    else if (typeof v === 'string' && v.length > max) out.push(`${k} is longer than ${max} characters`)
  }
  return out
}

/** A file that does not parse; read as the defaults. */
const INVALID = {}
function readFile(file: string): unknown {
  if (!existsSync(file)) return undefined
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    console.warn(`${file} is invalid, using defaults: ${e}`)
    return INVALID
  }
}

/** A diagram's own context. One that has none yet starts from main's look, without main's legend or subject:
 *  those mean something only for the diagram they were written for. */
function load(p: Project): { current: Diagram; issues: string[] } {
  const own = readFile(p.contextFile)
  if (own === INVALID) return { current: defaults(), issues: [`${basename(p.contextFile)} is not valid JSON; the canvas uses the defaults, and a save from the Context tab or set_context replaces the file`] }
  if (own !== undefined) {
    const { rules: _rules, ...current } = sanitize(own)
    return { current, issues: problems(own) }
  }
  const main = sanitize(readFile(join(p.dir, 'context.json')) ?? {})
  return { current: { ...defaults(), style: { ...main.style, legend: [], arrowLegend: '', uncoloured: '' } }, issues: [] }
}

type Diagram = Omit<Context, 'rules'>
/** `issues`: what the canvas could not use from context.json as it is on disk (problems()). */
const state = perDiagram((p) => load(p))
const shared = perProject((p) => ({ rules: sanitize(readFile(p.rulesFile)).rules }))
const context = (): Context => ({ ...state().current, rules: shared().rules })
export const getContext = context
export const contextIssues = () => state().issues

/** Saves the rules for the whole project and the rest for the current diagram, and tells the open pages. */
export async function setContext(raw: unknown) {
  const { rules, ...diagram } = sanitize(raw)
  state().current = diagram
  state().issues = []
  await writeJson(cur().contextFile, { version: FORMAT, ...diagram })
  if (rules !== shared().rules) {
    shared().rules = rules
    await writeJson(cur().rulesFile, { version: FORMAT, rules })
    broadcast({ type: 'context' })
  } else emit({ type: 'context' })
  changed({ what: 'context' })
  return context()
}

/** What set_context takes: only the fields given change. */
export type ContextPatch = {
  rules?: string
  about?: string
  layout?: Layout
  legend?: { color: string; meaning: string }[]
  arrowLegend?: string
  uncoloured?: string
  style?: Partial<Omit<Style, 'legend' | 'arrowLegend' | 'uncoloured'>>
}

/** set_context: merges the patch into the current context; refuses, instead of dropping, anything the Context tab cannot hold. */
export async function updateContext(patch: ContextPatch) {
  const c = context()
  const given = <T>(v: T | undefined, old: T) => (v === undefined ? old : v)
  const raw = {
    rules: given(patch.rules, c.rules),
    diagrams: given(patch.about, c.diagrams),
    ...(patch.layout ?? c.layout ? { layout: patch.layout ?? c.layout } : {}),
    style: { ...c.style, ...patch.style, legend: given(patch.legend, c.style.legend), arrowLegend: given(patch.arrowLegend, c.style.arrowLegend), uncoloured: given(patch.uncoloured, c.style.uncoloured) },
  }
  const bad = problems(raw)
  if (bad.length) throw new Error(`Context not saved: ${bad.join('; ')}.`)
  return setContext(raw)
}

/** add_legend_color: names one colour, or renames it when the legend has it already. */
export async function addLegendColor(color: string, meaning: string) {
  const name = paletteName(color)
  if (!name) throw new Error(`Unknown colour ${JSON.stringify(color)}: use ${COLORS.join(', ')} (or the hex of one of them).`)
  const { legend } = context().style
  const had = legend.find((l) => l.color === name)
  await updateContext({ legend: had ? legend.map((l) => (l.color === name ? { color: name, meaning } : l)) : [...legend, { color: name, meaning }] })
  return had ? `Legend: ${name} now means "${meaning}" (was "${had.meaning}").` : `Legend: added ${name} = "${meaning}".`
}

// ---------------------------------------------------------------- edits made outside the canvas
const watching = new Map<string, { watcher: FSWatcher; timer?: NodeJS.Timeout }>()

/** Calls `reload` in `p`'s scope when `file` changes. Watches the folder, since a save by rename replaces the file. */
function follow(file: string, p: Project, reload: () => void) {
  if (watching.has(file)) return
  try {
    const w = { watcher: watch(dirname(file)) } as { watcher: FSWatcher; timer?: NodeJS.Timeout }
    w.watcher.on('change', (_ev, name) => {
      if (name !== basename(file)) return
      clearTimeout(w.timer)
      w.timer = setTimeout(() => runIn(p, reload), 150)
    })
    w.watcher.on('error', () => unfollow(file)) // the folder went away (diagram deleted)
    w.watcher.unref() // the HTTP server keeps the process alive, not a watcher
    watching.set(file, w)
  } catch {
    /* no folder yet: the next request tries again */
  }
}
function unfollow(file: string) {
  const w = watching.get(file)
  clearTimeout(w?.timer)
  w?.watcher.close()
  watching.delete(file)
}

/** An editor or a script that writes context.json while the server runs: the canvas takes the file as it is (it is the
 *  source of truth), and what it cannot use is kept in `issues`, shown in the Context tab and by get_context. */
function reloadDiagram() {
  const file = cur().contextFile
  let raw: unknown
  try {
    if (!existsSync(file)) return
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    // Often a write still in progress: the next change event reads it again.
    state().issues = [`${basename(file)} is not valid JSON (${(e as Error).message}); the canvas keeps the last version it could read`]
    return emit({ type: 'context' })
  }
  const st = state()
  const { rules: _rules, ...next } = sanitize(raw)
  const issues = problems(raw)
  if (JSON.stringify(next) === JSON.stringify(st.current) && JSON.stringify(issues) === JSON.stringify(st.issues)) return // our own write
  st.current = next
  st.issues = issues
  if (issues.length) console.warn(`${file} was edited outside the canvas; not used: ${issues.join('; ')}`)
  emit({ type: 'context' })
  changed({ what: 'context' })
}

function reloadRules() {
  const raw = readFile(cur().rulesFile)
  if (raw === undefined) return
  const { rules } = sanitize(raw)
  if (rules === shared().rules) return
  shared().rules = rules
  broadcast({ type: 'context' })
}

/** Follows the diagram's context.json and the project's rules.json for edits made outside the canvas. */
export function watchContext(p: Project) {
  runIn(p, () => state()) // load before watching, so the first event compares against what was on disk
  follow(p.contextFile, p, reloadDiagram)
  follow(p.rulesFile, p, reloadRules)
}
export const unwatchContext = (p: Project) => unfollow(p.contextFile)

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length

/** The first drawing on an empty diagram that has no subject yet fills in its context, so the next session knows what
 *  the diagram is: what Claude says it is for and the user's layout choice (or else the kind of layout and its first box)
 *  as its subject, and a word limit that fits
 *  what was drawn (a 6-word limit made for architecture boxes would flag every itinerary entry). Never overwrites a subject
 *  the user wrote. A first drawing whose boxes explain themselves (`explained`) sets the box detail from auto to explain, so
 *  later boxes on it explain too. Returns a line for the tool result, or ''. */
export async function learnFromFirstDrawing(purpose: string | undefined, choice: string | undefined, layout: Layout | undefined, texts: string[], explained = false) {
  const c = context()
  if (!texts.length) return ''
  const detail = explained && c.style.detail === 'auto' ? ('explain' as const) : c.style.detail
  const detailLine = detail !== c.style.detail ? 'box detail auto → explain (a title with an explanation under it)' : ''
  if (c.diagrams.trim()) {
    // A subject the user wrote stays as it is; only the layout (and how much the boxes say) is recorded.
    if ((layout && !c.layout) || detailLine) await setContext({ ...c, ...(layout && !c.layout ? { layout } : {}), style: { ...c.style, detail } })
    return detailLine ? `\nSaved this diagram's context (Context tab): ${detailLine}.` : ''
  }
  const longest = Math.max(...texts.map(words))
  const maxWords = c.style.limitWords ? Math.min(30, Math.max(c.style.maxWords, longest)) : c.style.maxWords
  const first = texts.map((t) => t.replace(/\s+/g, ' ').trim()).find(Boolean)
  // The box titles are on the canvas already; only what it does not say is worth keeping.
  const parts = [purpose?.trim(), choice?.trim() && `Layout chosen by the user: ${choice.trim()}`].filter(Boolean)
  const diagrams = parts.length ? parts.join('\n\n') : layout && first ? `A ${layout} diagram, starting with "${first.slice(0, 120)}".` : ''
  const next: Context = { ...c, ...(layout ? { layout } : {}), style: { ...c.style, maxWords, detail }, diagrams }
  await setContext(next)
  const limit = [maxWords !== c.style.maxWords && `max words per box ${c.style.maxWords} → ${maxWords}`, detailLine].filter(Boolean).join(', ')
  if (!diagrams) return limit ? `\nSaved this diagram's context (Context tab): ${limit}.` : ''
  return `\nSaved this diagram's context (Context tab): about = "${diagrams}"${limit && `, ${limit}`}. Tell the user they can edit it there (what it is for, who reads it).`
}

/** Numbers the drawing code uses, derived from the style. Read at call time, so a change applies to the next drawing. */
export function styleValues() {
  const s = context().style
  const spacing = { compact: { gap: 12, pad: 16 }, normal: { gap: 24, pad: 24 }, spacious: { gap: 40, pad: 32 } }[s.spacing]
  return {
    ...spacing,
    fontSize: { small: 16, medium: 20, large: 24 }[s.textSize],
    fontFamily: { match: undefined, hand: 5, clean: 6, code: 3 }[s.font],
    roughness: s.look === 'sketchy' ? 1 : 0,
    rounded: s.corners === 'rounded',
    containers: s.containers,
    maxWords: s.limitWords ? s.maxWords : Infinity,
    detail: s.detail,
    legend: s.legend.map((l) => l.color),
    arrows: s.arrows,
  }
}

const EXPLAIN =
  'a short title (`text`) and, in `detail`, one or two sentences that explain it (what it is, why it matters or how it works). When a box has parts, steps or kinds, draw them as boxes inside it (`inside`). Notes hold a concrete example and the sources (links you checked) of the main boxes'

/** What goes in a box, by the diagram's detail setting and word limit. */
function boxRule(s: Style) {
  const words = s.limitWords ? ` (the title at most ${s.maxWords} words)` : ''
  if (s.detail === 'explain') return `- Box content: ${EXPLAIN}${words}.`
  if (s.detail === 'short') return s.limitWords ? `- Box text: at most ${s.maxWords} words; put detail in notes.` : '- Box text: keep it short; put detail in notes.'
  return `- Box content: for schedules, flows and lists of the user's own items keep the text short and put detail in notes. When the diagram explains a topic (what something is, how it works, an overview, research), give each box ${EXPLAIN}${words}.`
}

/** The context as Claude should read it (MCP instructions and get_context). */
export function renderContext(): string {
  const { rules, style: s, diagrams } = context()
  const issues = state().issues
  const style = [
    s.legend.length
      ? `- Colour legend: ${s.legend.map((l) => `${l.color} = ${l.meaning || '(unnamed)'}`).join('; ')}. Colour only what the legend names; leave everything else uncoloured.`
      : '- No colour legend: leave boxes uncoloured unless asked.',
    s.uncoloured.trim() && `- Left uncoloured: ${s.uncoloured.trim()}`,
    s.arrowLegend.trim() && `- Arrows: ${s.arrowLegend.trim()}`,
    boxRule(s),
    `- Look: ${s.look}, ${s.corners} corners, ${s.arrows} arrows, ${s.textSize} text, ${s.spacing} spacing${s.font === 'match' ? '' : `, ${s.font} font`}. The drawing tools apply these to new boxes; do not work around them.`,
  ]
  return [
    "# Context from the user (set in the canvas Context tab; it overrides your defaults)",
    rules.trim() && `## How to work with me (every diagram)\n${rules.trim()}`,
    `## This diagram's style\n${style.filter(Boolean).join('\n')}`,
    diagrams.trim() ? `## About this diagram\n${diagrams.trim()}` : '## About this diagram\nNot set yet: take what it is about from the user\'s request, not from other diagrams.',
    issues.length && `## Not used from context.json (edited outside the canvas)\n${issues.map((i) => `- ${i}`).join('\n')}\nFix it with set_context, not by editing the file.`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Reminders appended to a drawing tool's result when the new text or colours break the user's style. */
export function styleNote(texts: string[], colors: (string | undefined)[]) {
  const { legend, maxWords, limitWords } = context().style
  const notes: string[] = []
  const long = limitWords ? texts.filter((t) => t.trim().split(/\s+/).length > maxWords).length : 0
  if (long) notes.push(`${long} box text${long > 1 ? 's' : ''} longer than the ${maxWords}-word limit: shorten ${long > 1 ? 'them' : 'it'} with update_node.`)
  const stray = [...new Set(colors.filter((c): c is string => !!c && legend.length > 0 && !legend.some((l) => l.color === c)))]
  if (stray.length) notes.push(`Colour ${stray.join(', ')} is not in the legend: use only ${legend.map((l) => l.color).join(', ')}.`)
  return notes.length ? `\nStyle: ${notes.join(' ')}` : ''
}
