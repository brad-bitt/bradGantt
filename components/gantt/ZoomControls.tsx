'use client'
import { useGanttStore } from '@/lib/gantt/store'
import type { Zoom } from '@/lib/gantt/types'
import { cn } from '@/lib/utils'

const LEVELS: { value: Zoom; label: string }[] = [
  { value: 'day', label: 'Jour' },
  { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Mois' },
]

/**
 * Segments de zoom : une commande de niveau 2 (bordure, pas d'ombre), le segment courant en
 * jaune — le jaune ne signifie que « actif ».
 */
export function ZoomControls() {
  const zoom = useGanttStore((s) => s.zoom)
  const setZoom = useGanttStore((s) => s.setZoom)
  return (
    <div role="group" aria-label="Zoom" className="inline-flex rounded-control border border-line bg-surface">
      {LEVELS.map((l) => (
        <button
          key={l.value}
          type="button"
          onClick={() => setZoom(l.value)}
          aria-pressed={zoom === l.value}
          // Le nom accessible reste le mot entier quel que soit l'écran : sur un téléphone, seule
          // l'initiale est PEINTE, pour que zoom et boutons tiennent sur une ligne.
          aria-label={l.label}
          className={cn(
            'zone-tactile h-8 min-w-8 px-2 text-sm font-medium transition-colors duration-200 border-r border-line [--zone-x:0px] first:rounded-l-[inherit] last:rounded-r-[inherit] last:border-r-0 focus-ring sm:h-auto sm:min-w-0 sm:px-3 sm:py-1',
            zoom === l.value ? 'bg-accent-soft text-ink' : 'hover:bg-paper',
          )}
        >
          <span aria-hidden className="sm:hidden">{l.label[0]}</span>
          <span aria-hidden className="hidden sm:inline">{l.label}</span>
        </button>
      ))}
    </div>
  )
}
