'use client'
import { useGanttStore, selectCanEdit, selectHighlightActive } from '@/lib/gantt/store'
import type { Rect, Task } from '@/lib/gantt/types'
import { cn } from '@/lib/utils'
import { groupProgress } from '@/lib/gantt/summary'
import { useMemo } from 'react'
import { useOpenContextMenu } from './ContextMenu'

export function GroupBar({ task, rect }: { task: Task; rect: Rect }) {
  const selected = useGanttStore((s) => s.selection?.kind === 'task' && s.selection.id === task.id)
  const select = useGanttStore((s) => s.select)
  const openEditor = useGanttStore((s) => s.openEditor)
  const canEdit = useGanttStore(selectCanEdit)
  const openMenu = useOpenContextMenu()
  const highlightLate = useGanttStore(selectHighlightActive)
  const tasks = useGanttStore((s) => s.tasks)
  const progress = useMemo(() => groupProgress(Object.values(tasks).filter((t) => t.parentId === task.id)), [tasks, task.id])
  return (
    <div
      data-task-id={task.id}
      title={task.title}
      // Un groupe RÉSUME ses enfants : un trait fin à sa couleur, rempli de son avancement,
      // borné par deux montants. Il ne pèse pas plus lourd que ses tâches, mais se reconnaît
      // d'un coup d'œil : la couleur dit à quelle phase appartient chaque barre en dessous.
      className={cn('absolute rounded-full select-none', selected && 'outline-2 outline-accent outline-offset-2', highlightLate && 'opacity-50')}
      style={{
        left: rect.x, top: rect.y + rect.height / 2 - 4, width: rect.width, height: 8,
        backgroundColor: `color-mix(in srgb, ${task.color} 30%, var(--color-surface))`,
        '--bar-color': task.color,
      } as React.CSSProperties}
      onClick={() => select({ kind: 'task', id: task.id })}
      onDoubleClick={() => canEdit && openEditor({ mode: 'edit', taskId: task.id })}
      onContextMenu={(e) => openMenu(e, { kind: 'task', id: task.id })}
    >
      {progress !== null && progress > 0 && (
        <span className="absolute inset-y-0 left-0 rounded-full anim-jauge" style={{ width: `${progress}%`, backgroundColor: task.color }} aria-hidden />
      )}
      {/* Montants d'extrémité : ils bornent l'empan du groupe sans le fermer comme un objet. */}
      <span className="absolute left-0 -top-[5px] h-[18px] w-[2px]" style={{ backgroundColor: task.color }} aria-hidden />
      <span className="absolute right-0 -top-[5px] h-[18px] w-[2px]" style={{ backgroundColor: task.color }} aria-hidden />
    </div>
  )
}
