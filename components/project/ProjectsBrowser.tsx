'use client'
import { useEffect, useMemo, useState } from 'react'
import { ProjectCard, type ProjectListItem } from './ProjectCard'
import { CLE_EPINGLES, estTermine, rangerProjets } from '@/lib/projects/liste'
import { cn } from '@/lib/utils'

function lireEpingles(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_EPINGLES) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/**
 * La grille des projets, avec ce qui manquait dès qu'on en a plus de six : chercher, séparer ce
 * qui est fini de ce qui avance, épingler ceux qu'on ouvre tous les jours. Les épingles sont une
 * préférence de l'appareil, pas du compte.
 */
export function ProjectsBrowser({ projects }: { projects: ProjectListItem[] }) {
  const [onglet, setOnglet] = useState<'en-cours' | 'termines'>('en-cours')
  const [recherche, setRecherche] = useState('')
  const [epingles, setEpingles] = useState<string[]>([])
  useEffect(() => setEpingles(lireEpingles()), [])

  const termines = useMemo(() => projects.filter(estTermine).length, [projects])
  const shown = rangerProjets(projects, { onglet, recherche, epingles })
  const avecOutils = projects.length > 3 || termines > 0

  function basculer(id: string) {
    const next = epingles.includes(id) ? epingles.filter((x) => x !== id) : [...epingles, id]
    setEpingles(next)
    try { localStorage.setItem(CLE_EPINGLES, JSON.stringify(next)) } catch {}
  }

  return (
    <div className="space-y-4">
      {avecOutils && (
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Projets à montrer" className="inline-flex rounded-control border border-line bg-surface">
            {([['en-cours', 'En cours', projects.length - termines], ['termines', 'Terminés', termines]] as const).map(([v, label, n]) => (
              <button
                key={v}
                type="button"
                aria-pressed={onglet === v}
                onClick={() => setOnglet(v)}
                className={cn('zone-tactile border-r border-line px-3 py-1 text-sm font-medium [--zone-x:0px] first:rounded-l-[inherit] last:rounded-r-[inherit] last:border-r-0 focus-ring', onglet === v ? 'bg-accent-soft' : 'hover:bg-paper')}
              >
                {label} <span className="font-mono text-ink-soft">{n}</span>
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Chercher un projet"
            placeholder="Chercher un projet…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="h-10 w-full min-w-0 rounded-control border border-line bg-surface px-3 text-base focus-ring sm:h-9 sm:w-auto sm:max-w-xs sm:flex-1 sm:text-sm"
          />
        </div>
      )}
      {shown.length === 0 ? (
        <p className="text-sm text-ink-soft">
          {recherche ? 'Aucun projet ne porte ce nom.' : onglet === 'termines' ? 'Aucun projet terminé pour l’instant.' : 'Tout est terminé : bravo.'}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p, i) => (
            <li key={p.id} data-project-card={p.id} className="anim-carte min-w-0" style={{ '--rang': i } as React.CSSProperties}>
              <ProjectCard project={p} pinned={epingles.includes(p.id)} onTogglePin={() => basculer(p.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
