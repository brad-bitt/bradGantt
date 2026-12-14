import type { GanttEvent } from '@/lib/gantt/events'
import type { TicketEvent } from '@/lib/tickets/events'
import { animerChangement } from './mouvement'

/**
 * Ce qui change la STRUCTURE de l'écran s'anime : une tâche ou un ticket qui arrive ou part, un
 * rang qui change, un groupe qu'on replie, une tâche qui change de groupe, un ticket qui change
 * de colonne, des tâches suivantes décalées. Pas un déplacement de dates : la barre a déjà suivi le doigt pendant le geste, la
 * rejouer donnerait l'impression qu'elle revient de loin.
 */
export function ganttStructurel(events: GanttEvent[]): boolean {
  return events.some(
    (e) =>
      e.type === 'task.created' ||
      e.type === 'task.deleted' ||
      e.type === 'tasks.reordered' ||
      (e.type === 'task.updated' && ('collapsed' in e.patch || 'parentId' in e.patch)),
  ) ||
    // Plusieurs tâches qui changent de dates d'un coup : les suivantes décalées par une tâche
    // qu'on vient de déplacer. Elles n'ont pas suivi le doigt, elles glissent jusqu'à leur place.
    events.filter((e) => e.type === 'task.updated' && 'startDate' in e.patch).length > 1
}

export function ticketsStructurel(events: TicketEvent[]): boolean {
  return events.some(
    (e) => e.type === 'ticket.created' || e.type === 'ticket.deleted' || (e.type === 'ticket.updated' && 'status' in e.patch),
  )
}

export function animerSi<E>(structurel: (events: E[]) => boolean) {
  return (events: E[], apply: () => void) => (structurel(events) ? animerChangement(apply) : apply())
}
