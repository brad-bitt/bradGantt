'use client'
import { useGanttStore } from '@/lib/gantt/store'
import { ROW_HEIGHT, dayColumns, dateToX, monthCells, PX_PER_DAY } from '@/lib/gantt/geometry'
import { parseDate } from '@/lib/gantt/dates'
import { cn } from '@/lib/utils'

/** Lundi : le début d'une semaine ISO, marqué d'un trait plus net que les autres jours. */
const isMonday = (iso: string) => parseDate(iso).getDay() === 1
import { useGanttView } from './GanttView'

export function TimelineGrid() {
  const zoom = useGanttStore((s) => s.zoom)
  const today = useGanttStore((s) => s.today)
  const { layout } = useGanttView()
  const cols = dayColumns(layout.range, zoom, today)
  const months = monthCells(layout.range, zoom)
  const todayX = dateToX(today, layout.range, zoom)
  const inRange = today >= layout.range.start && today <= layout.range.end
  const jourJ = useGanttStore((s) => s.jourJ)
  const jourJInRange = !!jourJ && jourJ >= layout.range.start && jourJ <= layout.range.end

  /**
   * Hauteur de la zone de DONNÉES : une ligne sous la dernière tâche, trois au minimum pour
   * qu'un projet vide se lise encore comme un calendrier.
   *
   * Le décor, lui, descend désormais jusqu'en bas du conteneur (`inset-0`) et non plus jusqu'à
   * cette limite : sur un projet de quatre lignes, la moitié basse de l'écran n'était qu'un
   * aplat crème où l'axe du temps s'interrompait sans raison. Il ne redevient pas pour autant
   * « 80 % de grille sans données » : sous cette limite, le voile ci-dessous l'atténue et les
   * traits de ligne s'arrêtent net. Le calendrier continue, la grille non.
   */
  const dataHeight = Math.max(layout.height + ROW_HEIGHT, ROW_HEIGHT * 3)

  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden>
      {/* Bandes de mois alternées. Aux zooms semaine et mois, la grille n'avait aucun repère
          et la timeline se lisait comme une étendue de crème : le rythme des mois donne
          l'échelle sans ajouter de trait. Posées en premier, donc sous tout le reste. */}
      {months.map((m, i) => (
        i % 2 === 1 && <div key={m.key} className="absolute top-0 bottom-0 bg-surface" style={{ left: m.x, width: m.width }} />
      ))}
      {/* Week-ends : une bande unie à tous les zooms, et des hachures PAR-DESSUS au zoom jour
          seulement. Le motif rayé sur toute la hauteur et à tous les zooms faisait un moiré
          permanent au zoom semaine (colonnes de 12 px) ; à 40 px par jour il ne raye que deux
          colonnes sur sept, à 6 % d'encre, et dit « pas ouvré » d'un trait de crayon plutôt que
          d'un aplat de plus. */}
      {cols.filter((c) => c.isWeekend).map((c) => (
        <div
          key={c.date}
          className={cn('absolute top-0 bottom-0 bg-ink/[0.03]', zoom === 'day' && 'hatch opacity-[0.06]')}
          style={{ left: c.x, width: c.width }}
        />
      ))}
      {/* Colonne d'aujourd'hui : une teinte d'or voilé sur toute la hauteur, sous le trait rouge.
          Le jour courant est l'état actif de l'axe du temps ; il se lit d'un coup d'œil. */}
      {inRange && (
        <div data-testid="today-column" className="absolute top-0 bottom-0 bg-accent-soft" style={{ left: todayX, width: PX_PER_DAY[zoom] }} />
      )}
      {/* Séparations de jours. Un trait plein par jour dessinait un quadrillage de cahier ; le
          rythme est désormais à deux niveaux — pointillé fin entre les jours, trait net au lundi —
          pour que la semaine se lise comme un bloc et le jour comme une graduation. Au zoom
          semaine ne restent que les lundis (une colonne fait 12 px) ; au zoom mois, les bandes
          de mois suffisent. */}
      {zoom === 'day' && cols.map((c) => (
        isMonday(c.date) ? (
          <div key={c.date} className="absolute top-0 bottom-0 w-px bg-ink-soft/50" style={{ left: c.x }} />
        ) : (
          <div key={c.date} className="absolute top-0 bottom-0 w-px day-tick" style={{ left: c.x }} />
        )
      ))}
      {zoom === 'week' && cols.filter((c) => isMonday(c.date)).map((c) => (
        <div key={c.date} className="absolute top-0 bottom-0 w-px day-tick" style={{ left: c.x }} />
      ))}
      {/* Traits de ligne : POUR LES LIGNES RÉELLES seulement. Les prolonger sous la dernière
          tâche redessinerait un tableau vide, ce que le voile ne rattraperait pas — un trait
          horizontal se lit comme une ligne à remplir, une bande de mois non. */}
      {layout.rows.map((r) => (
        <div key={r.task.id} className="absolute left-0 right-0 border-b border-line" style={{ top: r.index * ROW_HEIGHT, height: ROW_HEIGHT }} />
      ))}
      {inRange && (
        // Centrée sur la colonne du jour, d'où le décalage d'une demi-colonne moins la moitié
        // de l'épaisseur du trait.
        <div data-testid="today-line" className="absolute top-0 bottom-0 bg-ink" style={{ left: todayX + PX_PER_DAY[zoom] / 2 - 1, width: 2 }} />
      )}
      {/* Le jour J : la date qui ne bouge pas, en double trait vert (la couleur des jalons
          d'arrivée), sur toute la hauteur. Le rouge reste au retard, l'or à « actif ». */}
      {jourJInRange && (
        <div
          data-testid="jour-j-line"
          aria-hidden
          className="absolute top-0 bottom-0 border-x-2 border-emerald"
          style={{ left: dateToX(jourJ!, layout.range, zoom) + PX_PER_DAY[zoom] / 2 - 3, width: 6, background: 'color-mix(in srgb, var(--color-emerald) 25%, transparent)' }}
        />
      )}
      {/* Voile. Posé EN DERNIER, donc par-dessus tout le décor : sous la zone de données, bandes
          de mois, week-ends et trait du jour s'estompent au lieu de disputer l'attention aux
          barres. Il laisse l'axe du temps lisible sans le laisser dominer. */}
      <div className="absolute inset-x-0 bottom-0 bg-paper/55" style={{ top: dataHeight }} />
    </div>
  )
}
