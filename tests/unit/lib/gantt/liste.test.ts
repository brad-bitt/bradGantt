import { describe, expect, it } from 'vitest'
import { rangerPourListe } from '@/lib/gantt/liste'
import { makeTask } from './fixtures'

const TODAY = '2026-10-06'

describe('rangerPourListe', () => {
  it('range chaque ligne dans sa rubrique, sans les groupes', () => {
    const r = rangerPourListe([
      makeTask({ id: 'g', type: 'group' }),
      makeTask({ id: 'late', startDate: '2026-09-28', endDate: '2026-10-02', progress: 40 }),
      makeTask({ id: 'now', startDate: '2026-10-05', endDate: '2026-10-09', progress: 10 }),
      makeTask({ id: 'soon', startDate: '2026-10-12', endDate: '2026-10-14' }),
      makeTask({ id: 'later', startDate: '2026-10-20', endDate: '2026-10-21' }),
      makeTask({ id: 'done', startDate: '2026-09-01', endDate: '2026-09-03', progress: 100 }),
      makeTask({ id: 'm', type: 'milestone', startDate: '2026-11-01', endDate: '2026-11-01' }),
      makeTask({ id: 'm-old', type: 'milestone', startDate: '2026-09-01', endDate: '2026-09-01' }),
    ], TODAY)
    expect(r.jalons.map((t) => t.id)).toEqual(['m'])
    expect(r.retard.map((t) => t.id)).toEqual(['late'])
    expect(r.semaine.map((t) => t.id)).toEqual(['now', 'soon'])
    expect(r.aVenir.map((t) => t.id)).toEqual(['later'])
    expect(r.fait.map((t) => t.id)).toEqual(['done', 'm-old'])
  })
})
