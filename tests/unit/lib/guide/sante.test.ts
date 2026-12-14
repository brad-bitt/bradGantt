import { conseilsDuPlanning } from '@/lib/guide/sante'
import { makeDep, makeTask } from '../gantt/fixtures'

const ids = (c: ReturnType<typeof conseilsDuPlanning>) => c.map((x) => x.id)
const today = '2026-09-20'

describe('conseilsDuPlanning', () => {
  it('un planning sain ne reçoit aucun conseil', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-21', endDate: '2026-09-25' })
    const m = makeTask({ id: 'm', type: 'milestone', startDate: '2026-09-26', endDate: '2026-09-26' })
    expect(conseilsDuPlanning({ tasks: [a, m], dependencies: [makeDep('a', 'm')], memberCount: 1, today })).toEqual([])
  })

  it('le retard d’abord, en visant le plus ancien', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-10', progress: 50 })
    const b = makeTask({ id: 'b', startDate: '2026-09-01', endDate: '2026-09-05', progress: 20 })
    const c = conseilsDuPlanning({ tasks: [a, b], dependencies: [], memberCount: 1, today })
    expect(c[0]).toMatchObject({ id: 'retard', titre: '2 tâches en retard', taskId: 'b' })
  })

  it('lien à reculons, tâche oubliée, tâche trop longue, jalon seul', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-30', progress: 0 })
    const b = makeTask({ id: 'b', startDate: '2026-09-29', endDate: '2026-10-02' })
    const m = makeTask({ id: 'm', type: 'milestone', startDate: '2026-10-10', endDate: '2026-10-10' })
    const c = conseilsDuPlanning({ tasks: [a, b, m], dependencies: [makeDep('a', 'b')], memberCount: 1, today })
    expect(ids(c)).toEqual(['conflit', 'oubli', 'longue', 'jalon-seul'])
    expect(c.find((x) => x.id === 'longue')!.titre).toBe(`« ${a.title} » dure 30 jours`)
  })

  it('à plusieurs, les tâches sans personne ; sans jalon dès cinq tâches', () => {
    const tasks = Array.from({ length: 5 }, (_, i) => makeTask({ id: `t${i}`, startDate: '2026-09-21', endDate: '2026-09-22', assigneeId: i === 0 ? 'u1' : null }))
    expect(ids(conseilsDuPlanning({ tasks, dependencies: [], memberCount: 2, today }))).toEqual(['sans-jalon', 'personne'])
    expect(ids(conseilsDuPlanning({ tasks, dependencies: [], memberCount: 1, today }))).toEqual(['sans-jalon'])
  })
})
