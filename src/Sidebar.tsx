import { useEffect, useState, type ReactNode } from 'react'
import { PROJECT_BASE } from './api.ts'
import type { Diagram } from './api.ts'
import { Diagrams } from './Diagrams.tsx'

type Project = { id: string; name: string; exists?: boolean; hasCanvas?: boolean; locked?: unknown }

export type NavMode = 'diagrams' | 'animations'

/** Left sidebar. Diagrams mode: the open project's diagrams and the other projects. Animations mode: only the presentation editor (`animations`), no switching. */
export function Sidebar({ diagrams, onChanged, flash, mode, setMode, animations, animationCount, width }: { diagrams: Diagram[]; onChanged: () => void; flash: (t: string) => void; mode: NavMode; setMode: (m: NavMode) => void; animations: ReactNode; animationCount: number; width: number | null }) {
  const [projects, setProjects] = useState<Project[]>([])
  useEffect(() => {
    fetch('/api/projects').then((r) => r.json()).then((l: Project[]) => Array.isArray(l) && setProjects(l)).catch(() => {})
  }, [])
  const here = `${PROJECT_BASE}`
  const current = projects.find((p) => `/p/${encodeURIComponent(p.id)}` === here || `/p/${p.id}` === here)
  const others = projects.filter((p) => p !== current && p.exists !== false && p.hasCanvas !== false && !p.locked)
  return (
    <aside className="sidebar" style={width ? { width } : undefined}>
      <a className="brand" href="/" title="All projects">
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
        <h4>Project</h4>
        <div className="project-name">{current?.name ?? 'Project'}</div>
        <Diagrams diagrams={diagrams} onChanged={onChanged} flash={flash} />
      </section>
      <section>
        <h4>Projects</h4>
        <ul className="projects">
          {others.map((p) => (
            <li key={p.id}>
              <a href={`/p/${encodeURIComponent(p.id)}/`} title={`Open "${p.name}"`}>
                <b>{p.name.charAt(0).toUpperCase()}</b>
                <span>{p.name}</span>
              </a>
            </li>
          ))}
          <li>
            <a className="all" href="/" title="All projects">
              <b>⊞</b>
              <span>All projects</span>
            </a>
          </li>
        </ul>
      </section>
        </>
      )}
    </aside>
  )
}
