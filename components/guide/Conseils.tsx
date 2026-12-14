'use client'
import { useMemo } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { useGanttStore } from '@/lib/gantt/store'
import { conseilsDuPlanning } from '@/lib/guide/sante'

/** Les conseils du projet ouvert, calculés sur ses lignes. Rend aussi leur nombre pour le menu. */
export function useConseils() {
  const tasks = useGanttStore((s) => s.tasks)
  const dependencies = useGanttStore((s) => s.dependencies)
  const memberCount = useGanttStore((s) => s.members.length)
  const today = useGanttStore((s) => s.today)
  return useMemo(
    () => conseilsDuPlanning({ tasks: Object.values(tasks), dependencies: Object.values(dependencies), memberCount, today }),
    [tasks, dependencies, memberCount, today],
  )
}

/**
 * « Santé du planning » : les règles de « Bien s'en servir », appliquées au projet ouvert. Chaque
 * conseil mène à la ligne concernée.
 */
export function Conseils({ open, onClose }: { open: boolean; onClose: () => void }) {
  const conseils = useConseils()
  const tasks = useGanttStore((s) => s.tasks)
  const select = useGanttStore((s) => s.select)
  const scrollToDate = useGanttStore((s) => s.scrollToDate)

  function voir(taskId: string) {
    const t = tasks[taskId]
    if (!t) return
    select({ kind: 'task', id: taskId })
    scrollToDate(t.startDate)
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} title="Conseils pour ce projet">
      <div data-testid="conseils" className="pb-2">
        {conseils.length === 0 ? (
          <p className="text-[15px]">Rien à redire : pas de retard, pas de flèche impossible, des tâches courtes et des jalons reliés. Beau planning.</p>
        ) : (
          <ul className="divide-y divide-line">
            {conseils.map((c) => (
              <li key={c.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">{c.titre}</p>
                  <p className="text-sm text-ink-soft">{c.detail}</p>
                </div>
                {c.taskId && <Button size="sm" variant="secondary" onClick={() => voir(c.taskId!)}>Voir</Button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
