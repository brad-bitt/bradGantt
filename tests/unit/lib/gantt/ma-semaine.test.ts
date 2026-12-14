import { describe, expect, it } from 'vitest'
import { maSemaine, type TacheDeLaSemaine } from '@/lib/gantt/ma-semaine'

const t = (p: Partial<TacheDeLaSemaine>): TacheDeLaSemaine => ({
  id: 'x', projectId: 'p', projectName: 'P', title: 'T', type: 'task', startDate: '2026-10-06', endDate: '2026-10-08',
  progress: 0, color: '#5B9DFF', assigneeId: 'moi', ...p,
})

describe('maSemaine', () => {
  it('ne garde que mes tâches non finies, rangées par échéance', () => {
    const r = maSemaine([
      t({ id: 'late', startDate: '2026-09-28', endDate: '2026-10-02' }),
      t({ id: 'now', startDate: '2026-10-05', endDate: '2026-10-09' }),
      t({ id: 'next', startDate: '2026-10-14', endDate: '2026-10-15' }),
      t({ id: 'far', startDate: '2026-11-14', endDate: '2026-11-15' }),
      t({ id: 'autre', assigneeId: 'lui' }),
      t({ id: 'fini', progress: 100 }),
      t({ id: 'm', type: 'milestone', startDate: '2026-10-10', endDate: '2026-10-10', assigneeId: null }),
    ], 'moi', '2026-10-06')
    expect(r.retard.map((x) => x.id)).toEqual(['late'])
    expect(r.semaine.map((x) => x.id)).toEqual(['now'])
    expect(r.prochaine.map((x) => x.id)).toEqual(['next'])
    expect(r.jalons.map((x) => x.id)).toEqual(['m'])
  })
})
