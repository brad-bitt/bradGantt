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

  it('une date à confirmer qui approche : la plus proche, et combien d’autres', () => {
    const m = makeTask({ id: 'm', type: 'milestone', title: 'Ventes', startDate: '2026-10-05', endDate: '2026-10-05', aConfirmer: true })
    const a = makeTask({ id: 'a', title: 'Montage', startDate: '2026-10-15', endDate: '2026-10-16', aConfirmer: true })
    const loin = makeTask({ id: 'l', startDate: '2026-12-01', endDate: '2026-12-02', aConfirmer: true })
    const sure = makeTask({ id: 's', startDate: '2026-09-25', endDate: '2026-09-26' })
    const deps = [makeDep('s', 'm'), makeDep('m', 'a'), makeDep('a', 'l')]
    const c = conseilsDuPlanning({ tasks: [a, m, loin, sure], dependencies: deps, memberCount: 1, today })
    expect(c).toEqual([{
      id: 'a-confirmer',
      titre: 'La date de « Ventes » est toujours à confirmer',
      detail: 'Elle arrive dans 15 jours. Fixe-la puis décoche « Date à confirmer » dans sa fiche. 1 autre date à confirmer arrive d’ici 30 jours.',
      taskId: 'm',
    }])
    // Au-delà de 30 jours, ou passée : rien à dire.
    expect(ids(conseilsDuPlanning({ tasks: [loin], dependencies: [], memberCount: 1, today }))).toEqual([])
    const finie = makeTask({ id: 'f', startDate: '2026-09-01', endDate: '2026-09-10', progress: 100, aConfirmer: true })
    expect(ids(conseilsDuPlanning({ tasks: [finie], dependencies: [], memberCount: 1, today }))).toEqual([])
  })

  it('à plusieurs, les tâches sans personne ; sans jalon dès cinq tâches', () => {
    const tasks = Array.from({ length: 5 }, (_, i) => makeTask({ id: `t${i}`, startDate: '2026-09-21', endDate: '2026-09-22', assigneeId: i === 0 ? 'u1' : null }))
    expect(ids(conseilsDuPlanning({ tasks, dependencies: [], memberCount: 2, today }))).toEqual(['sans-jalon', 'personne'])
    expect(ids(conseilsDuPlanning({ tasks, dependencies: [], memberCount: 1, today }))).toEqual(['sans-jalon'])
  })
})
