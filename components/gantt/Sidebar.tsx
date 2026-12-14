'use client'
import { cn } from '@/lib/utils'
import { ROW_HEIGHT } from '@/lib/gantt/geometry'
import { useGanttStore } from '@/lib/gantt/store'
import { useGanttView } from './GanttView'
import { SidebarRow } from './SidebarRow'

export function Sidebar() {
  const { layout, canEdit, reorder, sidebarWidth, compact, setSidebarWidth } = useGanttView()
  const openEditor = useGanttStore((s) => s.openEditor)
  return (
    // Le suivi et le relâchement du geste sont écoutés ICI, pas sur la poignée : dès le premier
    // pixel parcouru le pointeur en sort. `touch-none` empêche le doigt de faire défiler la page
    // au lieu de déplacer la ligne. Un `pointercancel` vaut relâchement : le geste n'écrit que si
    // la place visée a changé, il n'y a donc rien à annuler.
    <div
      data-testid="gantt-sidebar"
      // `z-[25]` : au-dessus des poignées de lien des barres (z-20) qui passent dessous en
      // défilant, au-dessous de l'en-tête collant (z-30). Sur téléphone, pas de poignée de
      // réordonnancement, donc pas de `touch-none` : le doigt doit pouvoir faire défiler la liste.
      className={cn('sticky left-0 z-[25] border-r border-line bg-surface', !compact && 'touch-none')}
      style={{ width: sidebarWidth, minWidth: sidebarWidth }}
      onPointerMove={reorder.onPointerMove}
      onPointerUp={reorder.onPointerUp}
      onPointerCancel={reorder.onPointerUp}
    >
      {layout.rows.map((row) => <SidebarRow key={row.task.id} row={row} />)}
      {!compact && setSidebarWidth && <ResizeHandle width={sidebarWidth} onChange={setSidebarWidth} />}
      {/* Ligne fantôme. Elle prolonge la liste d'un cran au lieu de la laisser s'arrêter net sur
          le vide, et offre le point d'entrée qui manquait en bas de liste : jusqu'ici, ajouter
          une tâche imposait de remonter à la barre d'outils. Elle est en pointillé et en encre
          douce — c'est une invite, pas une ligne du projet. */}
      {canEdit && layout.rows.length > 0 && (
        <button
          type="button"
          data-testid="sidebar-add-row"
          className="flex w-full items-center gap-2 border-b border-dashed border-line pr-2 text-left text-sm font-medium text-ink-soft hover:bg-paper hover:text-ink focus-ring"
          style={{ height: ROW_HEIGHT, paddingLeft: compact ? 12 : 32 }}
          onClick={() => openEditor({ mode: 'create', parentId: null, type: 'task' })}
        >
          <span aria-hidden className="font-mono">+</span>
          Ajouter une tâche
        </button>
      )}
    </div>
  )
}

/**
 * Bord droit de la colonne des tâches : on le tire pour lire des titres longs. Double-clic : la
 * largeur par défaut. Au clavier, les flèches l'élargissent ou la resserrent de 20 px.
 */
function ResizeHandle({ width, onChange }: { width: number; onChange: (w: number | null) => void }) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Largeur de la colonne des tâches"
      aria-valuenow={width}
      tabIndex={0}
      title="Tirer pour élargir · double-clic : largeur d’origine"
      data-testid="sidebar-resize"
      className="absolute inset-y-0 -right-1 z-30 w-2 cursor-col-resize touch-none hover:bg-accent/60 focus-visible:bg-accent focus-ring"
      onPointerDown={(e) => {
        e.stopPropagation()
        e.preventDefault()
        const startX = e.clientX
        const start = width
        const el = e.currentTarget
        el.setPointerCapture?.(e.pointerId)
        const move = (ev: PointerEvent) => onChange(start + ev.clientX - startX)
        const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up) }
        el.addEventListener('pointermove', move)
        el.addEventListener('pointerup', up)
        el.addEventListener('pointercancel', up)
      }}
      onDoubleClick={() => onChange(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); onChange(width + 20) }
        if (e.key === 'ArrowLeft') { e.preventDefault(); onChange(width - 20) }
      }}
    />
  )
}
