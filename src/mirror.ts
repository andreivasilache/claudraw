import { exportToSvg, restoreElements } from '@excalidraw/excalidraw'
import { api, diagramUrl } from './api.ts'

/** The picture of a diagram's saved scene for its readable copy (server/mirror.ts), asked for by the server: an SVG in the
 *  light theme with the scene embedded, so it shows on GitHub and opens again as a diagram in excalidraw.com. Any diagram
 *  of the project, not only the one this page shows. */
export async function renderMirror(reqId: string, diagram: string) {
  try {
    const scene = await fetch(`${diagramUrl(diagram)}/api/scene`).then((r) => r.json())
    const elements = restoreElements(scene.elements ?? [], null).filter((e) => !e.isDeleted)
    if (!elements.length) throw new Error('The diagram is empty.')
    const appState = { exportEmbedScene: true, exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: scene.appState?.viewBackgroundColor ?? '#ffffff' }
    const svg = await exportToSvg({ elements, appState, files: scene.files ?? {}, exportPadding: 20 })
    await api.exportResult({ reqId, data: new XMLSerializer().serializeToString(svg) })
  } catch (e) {
    await api.exportResult({ reqId, error: String((e as Error)?.message ?? e) })
  }
}
