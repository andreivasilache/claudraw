import type { ServerResponse } from 'node:http'

import { changed } from './changes.ts'
import { cur, perProject } from './project.ts'

/** Every open page of the project, with the diagram it shows. */
const clients = perProject(() => new Map<ServerResponse, string>())

export function subscribe(res: ServerResponse) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
  })
  res.write(': connected\n\n')
  const all = clients()
  all.set(res, cur().diagramId)
  const ping = setInterval(() => res.write(': ping\n\n'), 20000)
  res.on('close', () => {
    clearInterval(ping)
    all.delete(res)
  })
  changed({ what: 'page' })
}

const send = (event: Record<string, unknown>, to: (diagram: string) => boolean) => {
  const data = `data: ${JSON.stringify(event)}\n\n`
  for (const [c, d] of clients()) if (to(d)) c.write(data)
}

/** To the pages showing the current diagram. */
export const emit = (event: Record<string, unknown>) => {
  const id = cur().diagramId
  send(event, (d) => d === id)
}

/** To every page of the project, whatever diagram it shows (the diagram list changed). */
export const broadcast = (event: Record<string, unknown>) => send(event, () => true)

/** To one open page of the project, preferably one showing `diagram`; false when no page is open. */
export function sendOne(event: Record<string, unknown>, diagram: string) {
  const all = [...clients()]
  const page = all.find(([, d]) => d === diagram)?.[0] ?? all[0]?.[0]
  if (!page) return false
  page.write(`data: ${JSON.stringify(event)}\n\n`)
  return true
}

/** Diagrams that have a page open right now. */
export const openDiagrams = () => new Set(clients().values())
