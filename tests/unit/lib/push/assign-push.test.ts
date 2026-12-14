const flush = vi.fn()
vi.mock('@/lib/push/client', () => ({ requestPushFlush: () => flush() }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }))

import { withAssignPush as ganttWith } from '@/lib/gantt/client-commands'
import { withAssignPush as ticketsWith } from '@/lib/tickets/client-commands'
import type { GanttRepository } from '@/lib/gantt/repository'
import type { TicketRepository } from '@/lib/tickets/repository'
import type { Task } from '@/lib/gantt/types'

describe('confier prévient : une demande d’envoi après une écriture réussie qui touche l’assigné', () => {
  beforeEach(() => flush.mockReset())

  it('tâches : seulement quand l’assigné est posé', async () => {
    const repo = ganttWith({ insertTask: vi.fn(), updateTask: vi.fn() } as unknown as GanttRepository)
    await repo.updateTask('t1', { title: 'x' })
    expect(flush).not.toHaveBeenCalled()
    await repo.updateTask('t1', { assigneeId: 'u2' })
    await repo.insertTask({ assigneeId: 'u2' } as Task)
    expect(flush).toHaveBeenCalledTimes(2)
  })

  it('tâches : une écriture refusée ne demande rien', async () => {
    const repo = ganttWith({ updateTask: vi.fn().mockRejectedValue(new Error('rls')) } as unknown as GanttRepository)
    await expect(repo.updateTask('t1', { assigneeId: 'u2' })).rejects.toThrow('rls')
    expect(flush).not.toHaveBeenCalled()
  })

  it('tickets : création et réassignation', async () => {
    const repo = ticketsWith({ insertTicket: vi.fn().mockResolvedValue({ id: 'k' }), updateTicket: vi.fn() } as unknown as TicketRepository)
    await expect(repo.insertTicket({ assigneeId: null } as never)).resolves.toEqual({ id: 'k' })
    expect(flush).not.toHaveBeenCalled()
    await repo.insertTicket({ assigneeId: 'u2' } as never)
    await repo.updateTicket('k', { assigneeId: 'u3' })
    await repo.updateTicket('k', { status: 'done' })
    expect(flush).toHaveBeenCalledTimes(2)
  })
})
