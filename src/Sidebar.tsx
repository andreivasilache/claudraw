import { useEffect, useState } from 'react'
import { PROJECT_BASE } from './api.ts'
import type { Diagram } from './api.ts'
import { Diagrams } from './Diagrams.tsx'

type Project = { id: string; name: string; exists?: boolean; hasCanvas?: boolean; locked?: unknown }

/** Left sidebar: the other projects (one click opens them) and the open project's diagrams. */
export function Sidebar({ diagrams, onChanged, flash }: { diagrams: Diagram[]; onChanged: () => void; flash: (t: string) => void }) {
  const [projects, setProjects] = useState<Project[]>([])
  useEffect(() => {
    fetch('/api/projects').then((r) => r.json()).then((l: Project[]) => Array.isArray(l) && setProjects(l)).catch(() => {})
  }, [])
  const here = `${PROJECT_BASE}`
  const current = projects.find((p) => `/p/${encodeURIComponent(p.id)}` === here || `/p/${p.id}` === here)
  const others = projects.filter((p) => p !== current && p.exists !== false && p.hasCanvas !== false && !p.locked)
  return (
    <aside className="sidebar">
      <a className="brand" href="/" title="All projects">
        <img src="/logo.svg" alt="" />
        <span>Claudraw</span>
      </a>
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
    </aside>
  )
}
