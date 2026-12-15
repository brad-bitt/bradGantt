'use client'
import { useGanttStore } from '@/lib/gantt/store'
import { PX_PER_DAY, dateToX, monthCells, subCells } from '@/lib/gantt/geometry'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { parseDate } from '@/lib/gantt/dates'
import { useGanttView } from './GanttView'

export function TimelineHeader() {
  const zoom = useGanttStore((s) => s.zoom)
  const today = useGanttStore((s) => s.today)
  const { layout, sidebarWidth } = useGanttView()
  const months = monthCells(layout.range, zoom)
  const subs = subCells(layout.range, zoom)
  const todayInRange = today >= layout.range.start && today <= layout.range.end
  const jourJ = useGanttStore((s) => s.jourJ)
  const jourJInRange = !!jourJ && jourJ >= layout.range.start && jourJ <= layout.range.end
  const todayX = dateToX(today, layout.range, zoom) + PX_PER_DAY[zoom] / 2 - 1.5
  return (
    <div className="relative border-b border-line bg-surface" style={{ width: layout.width, height: '100%' }}>
      {/* Même alternance que la grille, pour que l'en-tête et le corps se lisent d'un bloc. */}
      {months.map((m, i) => {
        const moisDuJour = today >= m.key && dateToX(today, layout.range, zoom) < m.x + m.width
        return (
          <div
            key={m.key}
            // `overflow-clip` et non `truncate` : un `overflow: hidden` ferait de la cellule le
            // conteneur du libellé collant, qui ne collerait plus à rien.
            className={cn('absolute top-0 h-7 overflow-clip border-r border-line', i % 2 === 1 && 'bg-paper')}
            style={{ left: m.x, width: m.width }}
          >
            {/* Le mois reste lisible au bord gauche de la frise tant qu'on est dedans : sur un
                téléphone, son début était presque toujours hors champ, et rien ne disait de quel
                mois étaient les jours affichés. Il glisse avec le mois suivant, qui le pousse. */}
            <span
              data-testid="mois-entete"
              className={cn(
                'sticky inline-block whitespace-nowrap px-2 font-display text-sm font-semibold capitalize leading-7 text-ink',
                moisDuJour && 'underline decoration-accent decoration-2 underline-offset-4',
              )}
              style={{ left: sidebarWidth }}
            >
              {/* Un mois étroit (zoom Mois) dit « déc. 2026 », voire « déc. » : coupé, il ne
                  montrait que « 2026 ». */}
              {m.width >= 130 ? m.label : format(parseDate(m.key), m.width >= 80 ? 'MMM yyyy' : 'MMM', { locale: fr })}
            </span>
          </div>
        )
      })}
      {subs.map((c) => (
        <div
          key={c.key}
          className="absolute top-7 h-7 border-r border-line border-t border-t-line text-center font-mono text-xs leading-7 truncate text-ink-soft"
          style={{ left: c.x, width: c.width }}
        >
          {/* En dessous de ~24 px la cellule ne peut pas afficher son libellé sans le tronquer
              en bouillie : on la laisse vide, elle ne sert plus que de graduation. */}
          {c.width >= 24 ? c.label : ''}
        </div>
      ))}
      {/* La ligne du jour s'arrête désormais avec la grille ; ce talon la prolonge dans l'en-tête,
          qui reste collé en haut. Après un défilement vertical, c'est lui qui dit où l'on est. */}
      {jourJInRange && (
        <span
          className="absolute bottom-0.5 z-10 -translate-x-1/2 rounded-full bg-emerald px-1.5 font-mono text-xs font-medium text-black/80"
          style={{ left: dateToX(jourJ!, layout.range, zoom) + PX_PER_DAY[zoom] / 2 }}
        >
          Jour J
        </span>
      )}
      {todayInRange && (
        <div className="absolute bottom-0 z-10 bg-ink" style={{ left: todayX + 0.5, width: 2, height: 14 }} aria-hidden />
      )}
    </div>
  )
}
