import { cur, type Project } from './project.ts'

// Who wants to know that a diagram's saved data changed (scene, notes, context, its name), without the writers importing
// them: the readable copy in mirror.ts listens here.

export type Change = { what: 'scene' | 'notes' | 'context' | 'diagrams' | 'page'; deleted?: string }
type Listener = (p: Project, c: Change) => void
const listeners: Listener[] = []

export const onChange = (fn: Listener) => void listeners.push(fn)

/** Called by the writers, inside the scope of the diagram that changed. */
export function changed(c: Change) {
  const p = cur()
  for (const fn of listeners) {
    try {
      fn(p, c)
    } catch (e) {
      console.error(e)
    }
  }
}
