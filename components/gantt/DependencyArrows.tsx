'use client'
import { useGanttStore } from '@/lib/gantt/store'
import { arrowPath } from '@/lib/gantt/geometry'
import { conflictingDependencies } from '@/lib/gantt/scheduling'
import { useMemo } from 'react'
import { useGanttView } from './GanttView'
import { useOpenContextMenu } from './ContextMenu'

export function DependencyArrows() {
  const deps = useGanttStore((s) => s.dependencies)
  const selection = useGanttStore((s) => s.selection)
  const select = useGanttStore((s) => s.select)
  const drag = useGanttStore((s) => s.drag)
  const { layout } = useGanttView()
  const openMenu = useOpenContextMenu()
  // Sur les dates AFFICHÉES (aperçu du geste compris) : le rouge apparaît pendant qu'on glisse.
  const conflicts = useMemo(() => conflictingDependencies(layout.effective, Object.values(deps)), [layout.effective, deps])
  const focusTask = selection?.kind === 'task' ? selection.id : null

  return (
    // Le SVG ne capte rien par défaut (`pointer-events-none`) pour laisser passer les clics
    // vers les barres qu'il recouvre ; seul chaque groupe de flèche réactive la capture.
    <svg className="absolute inset-0 overflow-visible pointer-events-none" width={layout.width} height={layout.height} aria-hidden>
      <defs>
        <marker id="arrow-head" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0,0 L8,4 L0,8 z" className="fill-ink" />
        </marker>
        <marker id="arrow-head-soft" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0,0 L8,4 L0,8 z" className="fill-ink-soft" />
        </marker>
        <marker id="arrow-head-conflict" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0,0 L8,4 L0,8 z" className="fill-danger" />
        </marker>
      </defs>
      {Object.values(deps).map((d) => {
        const from = layout.rects[d.fromTaskId]
        const to = layout.rects[d.toTaskId]
        // Une extrémité repliée dans un groupe fermé n'a pas de rectangle : on ne trace rien.
        if (!from || !to) return null
        const path = arrowPath(from, to)
        const selected = selection?.kind === 'dependency' && selection.id === d.id
        const conflict = conflicts.has(d.id)
        // Au repos, une flèche est un trait fin et doux : elle dit « attend », elle ne doit pas
        // barrer les barres qu'elle traverse. Elle reprend l'encre quand on tient l'une de ses
        // deux tâches, et le rouge quand elle part à reculons.
        const strong = selected || conflict || focusTask === d.fromTaskId || focusTask === d.toTaskId
        return (
          <g
            key={d.id}
            data-dep-id={d.id}
            data-conflict={conflict || undefined}
            className="pointer-events-auto cursor-pointer"
            onClick={(e) => { e.stopPropagation(); select({ kind: 'dependency', id: d.id }) }}
            onContextMenu={(e) => openMenu(e, { kind: 'dependency', id: d.id })}
          >
            {conflict && <title>Cette tâche commence avant la fin de celle qu’elle attend</title>}
            {/* Tracé transparent épais : cible de clic confortable sur une flèche fine. */}
            <path d={path} stroke="transparent" strokeWidth={14} fill="none" />
            {/* Halo papier sous le trait : il détache la flèche de ce qu'elle traverse. */}
            <path d={path} className="stroke-paper" strokeOpacity={0.7} strokeWidth={selected ? 7 : strong ? 5 : 4} strokeLinecap="round" fill="none" />
            <path
              d={path}
              className={conflict ? 'stroke-danger' : strong ? 'stroke-ink' : 'stroke-ink-soft'}
              strokeOpacity={strong ? 1 : 0.7}
              strokeWidth={selected ? 3.5 : strong ? 2.5 : 1.5}
              strokeDasharray={selected ? '6 4' : undefined}
              fill="none"
              markerEnd={conflict ? 'url(#arrow-head-conflict)' : strong ? 'url(#arrow-head)' : 'url(#arrow-head-soft)'}
            />
          </g>
        )
      })}
      {/* Aperçu du lien en cours de tracé : de la source jusqu'au pointeur. En pointillé, pour
          qu'on ne le confonde pas avec une dépendance déjà enregistrée. La source repliée dans un
          groupe fermé n'a pas de rectangle — on ne trace alors rien. */}
      {drag?.mode === 'link' && layout.rects[drag.fromTaskId] && (() => {
        const r = layout.rects[drag.fromTaskId]
        return <line x1={r.x + r.width} y1={r.y + r.height / 2} x2={drag.x} y2={drag.y} className="stroke-ink" strokeWidth={3} strokeDasharray="6 4" />
      })()}
    </svg>
  )
}
