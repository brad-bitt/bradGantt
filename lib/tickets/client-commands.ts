'use client'
import { createClient } from '@/lib/supabase/client'
import { toast } from '@/lib/toast/store'
import { useTicketsStore } from './store'
import { createSupabaseTicketRepository, type TicketRepository } from './repository'
import { requestPushFlush } from '@/lib/push/client'
import { createTicketCommands, type TicketCommands } from './commands'
import { animerSi, ticketsStructurel } from '@/lib/anim/structure'

let instance: TicketCommands | null = null

/** Commandes branchées sur Supabase + toasts. Singleton côté navigateur, comme pour le Gantt. */
export function getTicketCommands(): TicketCommands {
  if (!instance) {
    instance = createTicketCommands({
      store: useTicketsStore,
      repo: withAssignPush(createSupabaseTicketRepository(createClient())),
      notify: toast.error,
      animate: animerSi(ticketsStructurel),
    })
  }
  return instance
}

/** Même règle que pour les tâches : un ticket confié prévient la personne. */
export function withAssignPush(repo: TicketRepository): TicketRepository {
  return {
    ...repo,
    async insertTicket(input) {
      const ticket = await repo.insertTicket(input)
      if (input.assigneeId) requestPushFlush()
      return ticket
    },
    async updateTicket(ticketId, patch) {
      await repo.updateTicket(ticketId, patch)
      if (patch.assigneeId) requestPushFlush()
    },
  }
}
