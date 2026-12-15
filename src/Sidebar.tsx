import { useEffect, useState, type ReactNode } from 'react'
import { DIAGRAM, PROJECT_ID } from './api.ts'
import type { Diagram } from './api.ts'
import { Diagrams } from './Diagrams.tsx'

/** An /api/projects entry: `workspace` is the id of the outermost listed project holding it (null for a workspace), `url`
 *  its page at the URL that shows where it is. */
type Project = { id: string; name: string; path: string; workspace: string | null; url: string; exists?: boolean; hasCanvas?: boolean; locked?: unknown; diagrams?: Diagram[] }

export type NavMode = 'diagrams' | 'animations'

const usable = (p: Project) => p.exists !== false && p.hasCanvas !== false && !p.locked
/** A diagram's page, at the URL that shows where it is: the project's `url`, then d/<diagram>. */
const pageUrl = (p: Project, diagram = 'main') => (diagram === 'main' ? p.url : `${p.url}d/${encodeURIComponent(diagram)}`)

/** Left sidebar. Diagrams mode: the current workspace (the open project's outermost folder) with its projects and their
 *  diagrams, so any of them is one click away, then the other workspaces. Animations mode: only the presentation editor
 *  (`animations`), no switching. */
export function Sidebar({ diagrams, onChanged, flash, mode, setMode, animations, animationCount, width }: { diagrams: Diagram[]; onChanged: () => void; flash: (t: string) => void; mode: NavMode; setMode: (m: NavMode) => void; animations: ReactNode; animationCount: number; width: number | null }) {
  const [projects, setProjects] = useState<Project[]>([])
  useEffect(() => {
    const load = () => fetch('/api/projects').then((r) => r.json()).then((l: Project[]) => Array.isArray(l) && setProjects(l)).catch(() => {})
    load()
    window.addEventListener('focus', load) // a project or diagram added elsewhere shows up on coming back
    return () => window.removeEventListener('focus', load)
  }, [])
  const current = projects.find((p) => p.id === PROJECT_ID)
  // Opened at another URL for the same page (/p/<id>/, a link from before): show the one that says where it is. The API
  // calls keep the prefix the page was loaded with; both reach the same project.
  useEffect(() => {
    if (!current?.url) return // none from a server older than this page
    const want = pageUrl(current, DIAGRAM)
    if (location.pathname.replace(/\/$/, '') !== want.replace(/\/$/, '')) history.replaceState(history.state, '', want + location.search + location.hash)
  }, [projects, current])
  const workspace = current && (projects.find((p) => p.id === current.workspace) ?? current)
  const members = workspace ? projects.filter((p) => p.workspace === workspace.id).sort((a, b) => a.path.localeCompare(b.path)) : []
  const others = projects.filter((p) => p !== workspace && !p.workspace && usable(p))
  const node = (p: Project) => <Node key={p.id} p={p} here={p === current} diagrams={diagrams} onChanged={onChanged} flash={flash} rel={workspace && p !== workspace ? p.path.slice(workspace.path.length + 1) : undefined} />
  return (
    <aside className="sidebar" style={width ? { width } : undefined}>
      <a className="brand" href="/" title="All workspaces">
        <img src="/logo.svg" alt="" />
        <span>Claudraw</span>
      </a>
      <nav className="nav-tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'diagrams'} className={mode === 'diagrams' ? 'on' : ''} onClick={() => setMode('diagrams')}>Diagrams</button>
        <button role="tab" aria-selected={mode === 'animations'} className={mode === 'animations' ? 'on' : ''} onClick={() => setMode('animations')}>
          Animations{animationCount > 0 && <span className="tab-count">{animationCount}</span>}
        </button>
      </nav>
      {mode === 'animations' ? (
        <section className="anim-mode">{animations}</section>
      ) : (
        <>
          <section>
            <h4>Workspace</h4>
            {workspace ? node(workspace) : <Diagrams diagrams={diagrams} onChanged={onChanged} flash={flash} />}
            {workspace && (
              <>
                <h4 className="sub">Projects{members.length ? ` · ${members.length}` : ''}</h4>
                <div className="ws-projects">
                  {members.map(node)}
                  {!members.length && <a className="ws-hint" href="/" title="Add one from the list page">No projects yet. Add one →</a>}
                </div>
              </>
            )}
          </section>
          <section>
            <h4>Other workspaces</h4>
            <ul className="projects">
              {others.map((p) => (
                <li key={p.id}>
                  <a href={p.url} title={`Open "${p.name}"`}>
                    <b>{p.name.charAt(0).toUpperCase()}</b>
                    <span>{p.name}</span>
                  </a>
                </li>
              ))}
              <li>
                <a className="all" href="/" title="All workspaces">
                  <b>⊞</b>
                  <span>All workspaces</span>
                </a>
              </li>
            </ul>
          </section>
        </>
      )}
    </aside>
  )
}

/** One project in the workspace tree: its name opens it, the arrow shows its diagrams. The open project is expanded and
 *  its diagrams can be created, renamed and deleted; another's are links. */
function Node({ p, here, diagrams, onChanged, flash, rel }: { p: Project; here: boolean; diagrams: Diagram[]; onChanged: () => void; flash: (t: string) => void; rel?: string }) {
  const [open, setOpen] = useState(here)
  const list = here ? diagrams : (p.diagrams ?? [])
  const ok = usable(p)
  return (
    <div className={`node${here ? ' here' : ''}${ok ? '' : ' off'}`}>
      <div className="node-head">
        <button className="chev" aria-expanded={open} title={open ? 'Hide diagrams' : 'Show diagrams'} onClick={() => setOpen(!open)} disabled={!ok}>▸</button>
        <a href={ok ? p.url : undefined} title={rel ? `./${rel}` : p.path}>
          <b>{p.name.charAt(0).toUpperCase()}</b>
          <span>{p.name}</span>
        </a>
        {ok && list.length > 0 && <i>{list.length}</i>}
      </div>
      {open && ok && (here ? (
        <Diagrams diagrams={diagrams} onChanged={onChanged} flash={flash} />
      ) : (
        <div className="diagrams">
          <ul>
            {list.map((d) => (
              <li key={d.id}>
                <a className="pick" href={pageUrl(p, d.id)} title={`Open "${d.name}" in ${p.name}`}>{d.name}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
