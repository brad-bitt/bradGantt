import { conflictingDependencies, pushSuccessors } from '@/lib/gantt/scheduling'
import { makeDep, makeTask } from './fixtures'

const byId = (...ts: ReturnType<typeof makeTask>[]) => Object.fromEntries(ts.map((t) => [t.id, t]))

describe('pushSuccessors : une tâche liée attend la fin de celle qui la précède', () => {
  it('décale la suivante au lendemain de la nouvelle fin, en gardant sa durée', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-03' })
    const b = makeTask({ id: 'b', startDate: '2026-09-04', endDate: '2026-09-06' })
    const out = pushSuccessors(byId(a, b), [makeDep('a', 'b')], { a: { startDate: '2026-09-03', endDate: '2026-09-05' } })
    expect(out).toEqual({ b: { startDate: '2026-09-06', endDate: '2026-09-08' } })
  })

  it('suit la chaîne de proche en proche', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-03' })
    const b = makeTask({ id: 'b', startDate: '2026-09-04', endDate: '2026-09-04' })
    const c = makeTask({ id: 'c', startDate: '2026-09-05', endDate: '2026-09-07' })
    const out = pushSuccessors(byId(a, b, c), [makeDep('a', 'b'), makeDep('b', 'c')], { a: { startDate: '2026-09-02', endDate: '2026-09-04' } })
    expect(out).toEqual({
      b: { startDate: '2026-09-05', endDate: '2026-09-05' },
      c: { startDate: '2026-09-06', endDate: '2026-09-08' },
    })
  })

  it('ne tire jamais une tâche vers le passé, et laisse en place celle qui a de la marge', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-03' })
    const b = makeTask({ id: 'b', startDate: '2026-09-20', endDate: '2026-09-22' })
    expect(pushSuccessors(byId(a, b), [makeDep('a', 'b')], { a: { startDate: '2026-08-20', endDate: '2026-08-22' } })).toEqual({})
    expect(pushSuccessors(byId(a, b), [makeDep('a', 'b')], { a: { startDate: '2026-09-05', endDate: '2026-09-07' } })).toEqual({})
  })

  it('prend la plus tardive de deux tâches attendues', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-03' })
    const x = makeTask({ id: 'x', startDate: '2026-09-01', endDate: '2026-09-10' })
    const b = makeTask({ id: 'b', startDate: '2026-09-11', endDate: '2026-09-12' })
    const out = pushSuccessors(byId(a, x, b), [makeDep('a', 'b'), makeDep('x', 'b')], { a: { startDate: '2026-09-05', endDate: '2026-09-07' } })
    expect(out).toEqual({})
  })

  it('ignore les groupes, dont les dates viennent de leurs tâches', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-03' })
    const g = makeTask({ id: 'g', type: 'group', startDate: '2026-09-01', endDate: '2026-09-01' })
    expect(pushSuccessors(byId(a, g), [makeDep('a', 'g')], { a: { startDate: '2026-09-05', endDate: '2026-09-07' } })).toEqual({})
  })
})

describe('conflictingDependencies : un lien qui part à reculons', () => {
  it('signale la suivante qui commence avant la fin de celle qu’elle attend', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-05' })
    const b = makeTask({ id: 'b', startDate: '2026-09-04', endDate: '2026-09-06' })
    const c = makeTask({ id: 'c', startDate: '2026-09-06', endDate: '2026-09-06' })
    const conflicts = conflictingDependencies(byId(a, b, c), [makeDep('a', 'b'), makeDep('a', 'c')])
    expect([...conflicts]).toEqual(['a->b'])
  })
})

describe('commandes : déplacer une tâche emmène celles qui l’attendent', () => {
  it('écrit la tâche puis la suivante, prévient, et revient en bloc sur un échec', async () => {
    const { useGanttStore } = await import('@/lib/gantt/store')
    const { createCommands } = await import('@/lib/gantt/commands')
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-03' })
    const b = makeTask({ id: 'b', startDate: '2026-09-04', endDate: '2026-09-05' })
    const hydrate = () => useGanttStore.getState().hydrate({
      projectId: 'p1', projectName: 'P', myRole: 'editor', members: [], today: '2026-08-31',
      tasks: [a, b], dependencies: [makeDep('a', 'b')],
    })
    hydrate()
    const updateTask = vi.fn().mockResolvedValue(undefined)
    const repo = { insertTask: vi.fn(), updateTask, deleteTask: vi.fn(), insertDependency: vi.fn(), deleteDependency: vi.fn(), reorderTasks: vi.fn() }
    const inform = vi.fn()
    const cmd = createCommands({ store: useGanttStore, repo, notify: vi.fn(), inform })
    expect(await cmd.moveTask('a', 2)).toBe(true)
    expect(useGanttStore.getState().tasks.b).toMatchObject({ startDate: '2026-09-06', endDate: '2026-09-07' })
    expect(updateTask.mock.calls.map((c) => c[0])).toEqual(['a', 'b'])
    expect(inform).toHaveBeenCalledWith('La tâche suivante a été décalée')

    hydrate()
    updateTask.mockReset().mockRejectedValue(new Error('réseau'))
    expect(await cmd.moveTask('a', 2)).toBe(false)
    expect(useGanttStore.getState().tasks.b).toMatchObject({ startDate: '2026-09-04', endDate: '2026-09-05' })
    expect(useGanttStore.getState().tasks.a).toMatchObject({ startDate: '2026-09-01' })
  })
})

describe('un jalon est un instant', () => {
  it('ce qui attend un jalon peut commencer le jour même', () => {
    const m = makeTask({ id: 'm', type: 'milestone', startDate: '2026-09-10', endDate: '2026-09-10' })
    const b = makeTask({ id: 'b', startDate: '2026-09-10', endDate: '2026-09-12' })
    expect(conflictingDependencies(byId(m, b), [makeDep('m', 'b')]).size).toBe(0)
    expect(pushSuccessors(byId(m, b), [makeDep('m', 'b')], { m: { startDate: '2026-09-11', endDate: '2026-09-11' } }))
      .toEqual({ b: { startDate: '2026-09-11', endDate: '2026-09-13' } })
  })
})
