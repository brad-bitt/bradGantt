'use client'
import { useGanttStore, selectHighlightActive } from '@/lib/gantt/store'
import { BAR_BORDER_PX, LINK_HANDLE_PX, labelFitsInside, resizeHandleWidth } from '@/lib/gantt/geometry'
import type { Rect, Task } from '@/lib/gantt/types'
import { cn } from '@/lib/utils'
import { useGanttView } from './GanttView'
import { useOpenContextMenu } from './ContextMenu'
import { isLate } from '@/lib/gantt/summary'

/** Épaisseur du liseré gauche de `.data-bar` (globals.css). */
const ACCENT_PX = 4

export function TaskBar({ task, rect }: { task: Task; rect: Rect }) {
  const selected = useGanttStore((s) => s.selection?.kind === 'task' && s.selection.id === task.id)
  const openEditor = useGanttStore((s) => s.openEditor)
  const { drag, canEdit } = useGanttView()
  const openMenu = useOpenContextMenu()
  const highlightLate = useGanttStore(selectHighlightActive)
  const today = useGanttStore((s) => s.today)
  const late = isLate(task, today)
  // Bornée au quart de la barre : à 8 px fixes, les deux poignées mangeaient toute barre plus
  // étroite que 16 px et il ne restait plus rien à saisir pour la déplacer (au zoom mois, une
  // tâche de 3 jours fait 12 px). Il reste désormais au moins la moitié de la barre.
  const handle = resizeHandleWidth(rect.width)
  const inside = labelFitsInside(task.title, rect.width)
  return (
    <div
      data-task-id={task.id}
      title={`${task.title} — ${task.aConfirmer ? '~ ' : ''}${task.startDate} → ${task.endDate}${task.aConfirmer ? ' (date à confirmer)' : ''}`}
      data-a-confirmer={task.aConfirmer || undefined}
      className={cn(
        // Plus d'`overflow-hidden` ici : la poignée de liaison de la tâche 12 déborde de la
        // barre. Le rognage du titre est assuré par le `truncate` du <span>, à qui `min-w-0`
        // donne le droit de rétrécir sous sa largeur de contenu (un enfant flex ne le fait pas
        // de lui-même).
        // `data-bar` : teinte pâle, filet à 40 %, liseré gauche (globals.css). La barre ne pose
        // que sa couleur, en variable ; la part de teinte vient du thème.
        'group/bar absolute flex items-center data-bar select-none touch-none',
        // Date pas encore sûre : hachures et filet en pointillés, la barre se lit « provisoire ».
        task.aConfirmer && 'data-bar-a-confirmer',
        // Mise en évidence : le retard prend un liseré rouge, tout le reste recule de moitié.
        highlightLate && late && 'data-bar-late',
        highlightLate && !late && 'opacity-50',
        canEdit && 'cursor-grab active:cursor-grabbing',
        selected && 'outline-2 outline-accent outline-offset-1',
      )}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, '--bar-color': task.color } as React.CSSProperties}
      // `onPointerDown` et non `onClick` : le geste doit être armé avant le premier déplacement.
      // La sélection reste assurée (le hook la pose même pour un lecteur).
      onPointerDown={(e) => drag.onBarPointerDown(e, task.id, 'move')}
      onDoubleClick={() => canEdit && openEditor({ mode: 'edit', taskId: task.id })}
      onContextMenu={(e) => openMenu(e, { kind: 'task', id: task.id })}
    >
      {/* Avancement : un trait de couleur pleine le long du bord bas (spec §7). Plus de hachures
          sous le titre, qui se lisait mal par-dessus. */}
      <div
        className="absolute bottom-0 left-0 data-bar-progress"
        style={{ width: `${task.progress}%` }}
        aria-hidden
      />
      {canEdit && (
        <>
          {/* Enfants de la barre : leur `stopPropagation` (dans le hook) empêche la barre
              d'armer un déplacement par-dessus le redimensionnement. */}
          {/* Décalées de l'épaisseur de la bordure : posées à `left: 0`, elles commenceraient
              après elle et se retrouveraient au milieu d'une barre étroite. À gauche, c'est le
              liseré de 4 px qu'il faut couvrir, pas le filet. */}
          <div
            data-handle="resize-start"
            className="absolute z-10 cursor-ew-resize"
            style={{ width: handle, left: -ACCENT_PX, top: -BAR_BORDER_PX, bottom: -BAR_BORDER_PX }}
            onPointerDown={(e) => drag.onBarPointerDown(e, task.id, 'resize-start')}
          />
          <div
            data-handle="resize-end"
            className="absolute z-10 cursor-ew-resize"
            style={{ width: handle, right: -BAR_BORDER_PX, top: -BAR_BORDER_PX, bottom: -BAR_BORDER_PX }}
            onPointerDown={(e) => drag.onBarPointerDown(e, task.id, 'resize-end')}
          />
          {/* Posée entièrement HORS de la barre : voir `LINK_HANDLE_PX`. Un décalage exprimé en
              classe (`-right-4`) ne le permet pas — il faut y ajouter l'épaisseur de la bordure. */}
          {/* Invisible au repos : une pastille claire par barre, en permanence, se lisait comme
              un artefact détaché du dessin. C'est l'OPACITÉ qui tombe, pas le rendu — la pastille
              reste dans le document, donc la zone de saisie du geste ne bouge pas d'un pixel
              selon qu'on survole ou non. Elle revient au survol, au clavier et sur la barre
              sélectionnée, les trois manières d'avoir cette barre « en main ». */}
          <button
            type="button"
            aria-label="Créer une dépendance"
            style={{ width: LINK_HANDLE_PX, height: LINK_HANDLE_PX, right: -(LINK_HANDLE_PX + BAR_BORDER_PX) }}
            className={cn(
              'absolute top-1/2 z-20 -translate-y-1/2 rounded-full border border-ink-soft bg-surface cursor-crosshair hover:bg-accent-soft',
              'opacity-0 transition-opacity group-hover/bar:opacity-100 focus-visible:opacity-100 touch:opacity-100',
              selected && 'opacity-100',
            )}
            onPointerDown={(e) => drag.onLinkPointerDown(e, task.id)}
            // Le geste se joue au pointeur ; le clic qui le suit ne doit pas remonter à la barre.
            onClick={(e) => e.stopPropagation()}
          />
        </>
      )}
      {inside ? (
        <span className="relative min-w-0 truncate px-2 text-sm font-medium text-ink">{task.title}</span>
      ) : (
        // Trop court pour son titre : il se lit à droite de la barre, après la poignée de liaison.
        <span data-label-outside className="pointer-events-none absolute left-full ml-6 whitespace-nowrap text-sm font-medium text-ink">{task.title}</span>
      )}
    </div>
  )
}
