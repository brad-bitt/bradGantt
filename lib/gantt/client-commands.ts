'use client'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/toast/store'
import { useGanttStore } from './store'
import { createSupabaseRepository, type GanttRepository } from './repository'
import { requestPushFlush } from '@/lib/push/client'
import { createCommands, type GanttCommands } from './commands'
import { animerSi, ganttStructurel } from '@/lib/anim/structure'

let instance: GanttCommands | null = null

/** Commandes branchées sur Supabase + toasts. Singleton côté navigateur. */
export function getGanttCommands(): GanttCommands {
  if (!instance) {
    instance = createCommands({ store: useGanttStore, repo: withAssignPush(createSupabaseRepository(createClient())), notify: toast.error, inform: toast.success, animate: animerSi(ganttStructurel) })
  }
  return instance
}

/**
 * Confier une tâche à quelqu'un le prévient sur son téléphone : après l'écriture réussie, on
 * demande au serveur d'envoyer la notification que la base vient de préparer.
 */
export function withAssignPush(repo: GanttRepository): GanttRepository {
  return {
    ...repo,
    async insertTask(task) {
      await repo.insertTask(task)
      if (task.assigneeId) requestPushFlush()
    },
    async updateTask(taskId, patch) {
      await repo.updateTask(taskId, patch)
      if (patch.assigneeId) requestPushFlush()
    },
  }
}
