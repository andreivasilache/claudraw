export const PALETTE: Record<string, [string, string]> = {
  blue: ['#1971c2', '#a5d8ff'],
  green: ['#2f9e44', '#b2f2bb'],
  orange: ['#e8590c', '#ffd8a8'],
  red: ['#e03131', '#ffc9c9'],
  purple: ['#9c36b5', '#eebefa'],
  yellow: ['#f08c00', '#ffec99'],
  gray: ['#495057', '#dee2e6'],
}
export const COLORS = Object.keys(PALETTE) as [string, ...string[]]

/** The palette name for a name in any case ("Blue", "grey") or the hex of a palette stroke or fill; undefined otherwise. */
export function paletteName(c: unknown): string | undefined {
  if (typeof c !== 'string') return undefined
  const v = c.trim().toLowerCase()
  if (v === 'grey') return 'gray'
  if (PALETTE[v]) return v
  return COLORS.find((n) => PALETTE[n].includes(v))
}
