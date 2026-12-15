'use client'
import { useGanttStore } from '@/lib/gantt/store'
import { getGanttCommands } from '@/lib/gantt/client-commands'
import { ROW_HEIGHT } from '@/lib/gantt/geometry'
import { siblingsOf } from '@/lib/gantt/scheduling'
import type { Row } from '@/lib/gantt/types'
import { countDone } from '@/lib/tickets/summary'
import { Avatar } from '@/components/ui/Avatar'
import { Chevron } from '@/components/ui/Chevron'
import { cn } from '@/lib/utils'
import { groupProgress } from '@/lib/gantt/summary'
import { useMemo } from 'react'
import { useGanttView } from './GanttView'
import { useOpenContextMenu } from './ContextMenu'

export function SidebarRow({ row }: { row: Row }) {
  const { task, depth } = row
  const { canEdit, reorder, compact } = useGanttView()
  const selected = useGanttStore((s) => s.selection?.kind === 'task' && s.selection.id === task.id)
  /**
   * Cette ligne est la place VISÉE par le geste en cours. Le sélecteur retourne un booléen et
   * non l'objet de geste : la sidebar entière se re-rendrait à chaque image, alors que seules
   * deux lignes changent d'apparence.
   */
  const isDropTarget = useGanttStore((s) => {
    const d = s.drag
    if (!d || d.mode !== 'reorder' || d.taskId === task.id) return false
    const moving = s.tasks[d.taskId]
    if (!moving || moving.parentId !== task.parentId) return false
    return siblingsOf(Object.values(s.tasks), task).findIndex((x) => x.id === task.id) === d.targetIndex
  })
  const cachees = useGanttStore((s) => task.type === 'group' && task.collapsed ? Object.values(s.tasks).filter((t) => t.parentId === task.id).length : 0)
  const select = useGanttStore((s) => s.select)
  const allerALaTache = useGanttStore((s) => s.allerALaTache)
  const openEditor = useGanttStore((s) => s.openEditor)
  const assignee = useGanttStore((s) => s.members.find((m) => m.userId === task.assigneeId))
  const ticketsEnabled = useGanttStore((s) => s.ticketsEnabled)
  // La référence du tableau vient du store et reste stable entre deux rendus : la lire
  // directement ne provoque pas de boucle, contrairement à un calcul fait dans le sélecteur.
  const ticketSummaries = useGanttStore((s) => s.ticketsByTask[task.id])
  const openMenu = useOpenContextMenu()
  const allTasks = useGanttStore((s) => s.tasks)
  const groupPct = useMemo(
    () => (task.type === 'group' ? groupProgress(Object.values(allTasks).filter((t) => t.parentId === task.id)) : null),
    [allTasks, task.id, task.type],
  )

  return (
    <div
      data-row-task-id={task.id}
      className={cn(
        'group/row relative flex items-center border-b border-line pr-2 select-none',
        // Sur un écran étroit, chaque pixel d'interligne est pris sur le titre.
        compact ? 'gap-1' : 'gap-2',
        // La ligne de groupe se distingue par un fond, pas par un trait de plus : elle coiffe ses
        // enfants, la sidebar doit le dire sans ajouter de bordure au décompte.
        // Exclusifs : `cn` ne fusionne pas deux `bg-*`, l'ordre de la feuille trancherait.
        selected ? 'bg-accent-soft' : task.type === 'group' && 'bg-paper',
        isDropTarget && 'shadow-[inset_0_3px_0_var(--color-ink)]',
      )}
      // Retrait d'enfant resserré sur un écran étroit : 32 px, c'est un quart d'une sidebar compacte.
      style={{ height: ROW_HEIGHT, paddingLeft: depth === 1 ? (compact ? 20 : 32) : 8 }}
      // Toucher un nom sélectionne la tâche ET amène la frise jusqu'à sa barre : sur un téléphone,
      // elle était souvent hors champ, et rien ne disait où chercher.
      onClick={() => { select({ kind: 'task', id: task.id }); allerALaTache(task.id) }}
      onDoubleClick={() => canEdit && openEditor({ mode: 'edit', taskId: task.id })}
      onContextMenu={(e) => openMenu(e, { kind: 'task', id: task.id })}
    >
      {/* Largeur réservée même pour un lecteur : sans elle, les colonnes de la sidebar se
          décaleraient d'un rôle à l'autre. */}
      {/* Sur téléphone, pas de poignée : glisser une ligne au doigt dans une colonne de 170 px
          ne marche pas, et ses 20 px manquaient au titre (« P… »). Le ⋯ garde les commandes. */}
      {compact ? null : canEdit ? (
        <button
          type="button"
          aria-label="Réordonner"
          // Même règle que la poignée de liaison : l'opacité tombe, le bouton reste. La colonne
          // garde donc sa largeur, et la ligne ne sursaute pas au passage de la souris.
          className="w-4 shrink-0 cursor-grab font-mono leading-none text-ink-soft opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100 touch:opacity-100 active:cursor-grabbing focus-ring"
          onPointerDown={(e) => reorder.onGripPointerDown(e, task.id)}
          onClick={(e) => e.stopPropagation()}
        >
          ⋮⋮
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}
      {/* Le repli n'est PAS un pli d'affichage : `collapsed` est persisté et partagé par tout le
          projet. Un lecteur en voit donc l'état, sans pouvoir le changer — le bouton deviendrait
          une commande refusée par la RLS, c'est-à-dire un toast d'erreur à chaque clic. */}
      {task.type === 'group' && canEdit ? (
        <button
          type="button"
          aria-label={task.collapsed ? 'Déplier' : 'Replier'}
          aria-expanded={!task.collapsed}
          // Zone de 32 px pour le doigt, autour d'une pastille de 24 px.
          className="zone-tactile -my-1 grid size-8 shrink-0 place-items-center rounded-control focus-ring [--zone-x:16px] hover:bg-ink/6"
          onClick={(e) => { e.stopPropagation(); void getGanttCommands().toggleGroup(task.id) }}
        >
          <Chevron ouvert={!task.collapsed} />
        </button>
      ) : task.type === 'group' ? (
        <span className="grid size-8 shrink-0 place-items-center opacity-60"><Chevron ouvert={!task.collapsed} /></span>
      ) : !compact ? (
        // Colonne du chevron réservée sur une ligne de tâche, pour aligner les titres — au bureau
        // seulement : sur un téléphone, ces 20 px de vide sont un cinquième du titre.
        <span className="w-5 shrink-0" />
      ) : null}
      {task.type === 'milestone' && (task.aConfirmer
        // Date à confirmer : creux et en pointillés, comme sur la frise.
        ? <span className="size-3 shrink-0 rotate-45 border-2 border-dashed bg-surface" style={{ borderColor: task.color }} aria-hidden />
        : <span className="size-3 shrink-0 rotate-45 border border-ink-soft" style={{ backgroundColor: task.color }} aria-hidden />)}
      {task.type === 'group' && !compact && <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: task.color }} aria-hidden />}
      {/* Sur téléphone, deux lignes plutôt qu'une ellipse : dans une colonne de 145 px, une ligne
          ne gardait que « Shortlist d… ». 48 px de rangée tiennent deux lignes de 14 px. */}
      <span className={cn('min-w-0 flex-1', compact ? 'line-clamp-2 text-sm leading-tight hyphens-auto [overflow-wrap:anywhere]' : 'truncate text-base', task.type === 'group' && 'font-display font-medium')}>{task.title}</span>
      {/* Le pourcentage d'un groupe se lit déjà sur sa barre : sur téléphone, le titre passe avant. */}
      {/* Replié, le groupe dit ce qu'il cache : sans quoi on ne savait pas qu'il y avait
          quelque chose à déplier. */}
      {task.type === 'group' && task.collapsed && cachees > 0 && (
        <span className="shrink-0 rounded-full bg-accent-soft px-1.5 font-mono text-xs text-ink" title={`${cachees} ligne${cachees > 1 ? 's' : ''} repliée${cachees > 1 ? 's' : ''}`}>+{cachees}</span>
      )}
      {task.type === 'group' && groupPct !== null && !compact && (
        <span className="shrink-0 font-mono text-xs text-ink-soft" title="Avancement du groupe">{groupPct} %</span>
      )}
      {/* Compteur de tickets, effacé en mode compact comme l'avatar : sur un téléphone, ces
          quelques pixels sont pris sur le titre, qui est la seule chose indispensable. */}
      {ticketsEnabled && ticketSummaries && ticketSummaries.length > 0 && !compact && (() => {
        const { done, total } = countDone(ticketSummaries)
        return (
          // Texte masqué plutôt qu'aria-label : sur un <span> sans rôle, le nom n'est pas
          // annoncé de façon fiable.
          <span className="shrink-0">
            <span className="sr-only">{`${done} ticket${done > 1 ? 's' : ''} terminé${done > 1 ? 's' : ''} sur ${total}`}</span>
            {/* « ⌗ » dit de quoi parle la fraction : un « 1/2 » nu se lisait comme une date. */}
            <span aria-hidden className="font-mono text-xs text-ink-soft">⌗ {done}/{total}</span>
          </span>
        )
      })()}
      {/* L'assigné reste lisible dans l'éditeur : sur un écran étroit, son avatar cède la place au titre. */}
      {assignee && !compact && <Avatar name={assignee.displayName} color={assignee.color} src={assignee.avatarUrl} size="xs" />}
      {/* Les commandes de ligne ne PRENNENT plus de place : posées par-dessus la fin de la ligne,
          elles n'apparaissent qu'au survol (ou au clavier). Réservées en permanence, même
          invisibles, elles mangeaient 90 px de chaque titre (« Cont… », « Rése… »). Au téléphone,
          seul ⋯ reste, dans le flux : son menu porte aussi « Ajouter après » et « Ajouter une
          tâche dans le groupe ». */}
      {canEdit && !compact && (
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
          {/* Enchaînement. Sur une tâche ou un jalon : une TÂCHE frère, insérée juste après et
              liée par défaut. Sur un groupe : le GROUPE suivant. */}
          <button
            type="button"
            aria-label={`Ajouter après « ${task.title} »`}
            title={`Ajouter après « ${task.title} »`}
            className={cn(HOVER_BUTTON, 'touch:hidden font-mono text-xs')}
            onClick={(e) => {
              e.stopPropagation()
              openEditor({
                mode: 'create',
                parentId: task.type === 'group' ? null : task.parentId,
                type: task.type === 'group' ? 'group' : 'task',
                afterTaskId: task.id,
              })
            }}
          >
            ↳
          </button>
          {task.type === 'group' && (
            <button
              type="button"
              aria-label="Ajouter une tâche au groupe"
              title="Ajouter une tâche au groupe"
              className={cn(HOVER_BUTTON, 'touch:hidden font-medium')}
              onClick={(e) => { e.stopPropagation(); openEditor({ mode: 'create', parentId: task.id, type: 'task' }) }}
            >
              +
            </button>
          )}
          <MenuButton task={task} className={cn(HOVER_BUTTON, 'zone-tactile [--zone-x:22px] group-focus-within/row:opacity-100 touch:opacity-100')} />
        </div>
      )}
      {canEdit && compact && <MenuButton task={task} className="size-8 shrink-0 rounded-control font-medium leading-none opacity-100 hover:bg-paper hover:text-ink focus-ring" />}
    </div>
  )
}

/** Bouton de ligne révélé au survol : posé par-dessus le titre, il a son propre fond. */
const HOVER_BUTTON =
  'size-7 shrink-0 rounded-control bg-surface text-ink-soft leading-none shadow-float opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100 touch:opacity-100 hover:bg-paper hover:text-ink focus-ring'

/**
 * Le chemin VISIBLE vers le menu de la ligne. Clic droit et double-clic restent, mais ne se
 * devinent pas — et au doigt, ce bouton est la seule porte. Il ouvre le MÊME menu contextuel,
 * ancré sous lui, pour ne pas maintenir deux listes de commandes.
 */
function MenuButton({ task, className }: { task: Row['task']; className: string }) {
  const select = useGanttStore((s) => s.select)
  const openMenuAt = useGanttStore((s) => s.openMenu)
  return (
    <button
      type="button"
      aria-label={`Actions de « ${task.title} »`}
      aria-haspopup="menu"
      className={className}
      onClick={(e) => {
        e.stopPropagation()
        const r = e.currentTarget.getBoundingClientRect()
        select({ kind: 'task', id: task.id })
        openMenuAt({ x: r.left, y: r.bottom + 4, target: { kind: 'task', id: task.id } })
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <span aria-hidden>⋯</span>
    </button>
  )
}
