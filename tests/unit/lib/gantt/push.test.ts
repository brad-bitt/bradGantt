import { checkLink, conflictingDependencies, debutAuPlusTot, pushSuccessors } from '@/lib/gantt/scheduling'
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

  it('un groupe vide se comporte comme une tâche : ses dates stockées sont celles qu’on voit', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-03' })
    const g = makeTask({ id: 'g', type: 'group', startDate: '2026-09-04', endDate: '2026-09-04' })
    expect(pushSuccessors(byId(a, g), [makeDep('a', 'g')], { a: { startDate: '2026-09-05', endDate: '2026-09-07' } }))
      .toEqual({ g: { startDate: '2026-09-08', endDate: '2026-09-08' } })
  })
})

describe('pushSuccessors : un groupe qui en attend un autre', () => {
  // Logistique (l1, l2) puis Communication (c1, c2), qui commence le lendemain de sa fin.
  const G1 = makeTask({ id: 'G1', type: 'group', startDate: '2026-01-01', endDate: '2026-01-01' })
  const l1 = makeTask({ id: 'l1', parentId: 'G1', startDate: '2026-09-01', endDate: '2026-09-03' })
  const l2 = makeTask({ id: 'l2', parentId: 'G1', startDate: '2026-09-02', endDate: '2026-09-05' })
  const G2 = makeTask({ id: 'G2', type: 'group', startDate: '2026-01-01', endDate: '2026-01-01' })
  const c1 = makeTask({ id: 'c1', parentId: 'G2', startDate: '2026-09-06', endDate: '2026-09-07' })
  const c2 = makeTask({ id: 'c2', parentId: 'G2', startDate: '2026-09-09', endDate: '2026-09-10' })
  const tout = byId(G1, l1, l2, G2, c1, c2)
  const lien = [makeDep('G1', 'G2')]

  it('allonger la dernière tâche du premier groupe fait glisser TOUT le second, écarts gardés', () => {
    const out = pushSuccessors(tout, lien, { l2: { startDate: '2026-09-02', endDate: '2026-09-07' } })
    expect(out).toEqual({
      c1: { startDate: '2026-09-08', endDate: '2026-09-09' },
      c2: { startDate: '2026-09-11', endDate: '2026-09-12' },
    })
  })

  it('une tâche du premier groupe qui ne change pas sa fin ne pousse rien', () => {
    expect(pushSuccessors(tout, lien, { l1: { startDate: '2026-09-02', endDate: '2026-09-04' } })).toEqual({})
  })

  it('le lien posé (« Commence après ») range le second groupe derrière le premier', () => {
    const tot = byId(G1, l1, l2, G2, { ...c1, startDate: '2026-09-01', endDate: '2026-09-02' }, c2)
    const out = pushSuccessors(tot, lien, { G1: { startDate: '2026-09-01', endDate: '2026-09-05' } })
    expect(out).toEqual({
      c1: { startDate: '2026-09-06', endDate: '2026-09-07' },
      c2: { startDate: '2026-09-14', endDate: '2026-09-15' },
    })
  })

  it('une tâche qu’on vient de placer à la main dans le second groupe n’est pas reprise', () => {
    const out = pushSuccessors(tout, lien, {
      l2: { startDate: '2026-09-02', endDate: '2026-09-10' },
      c1: { startDate: '2026-09-01', endDate: '2026-09-02' },
    })
    // c2 glisse au lendemain de la nouvelle fin ; c1, posée à la main trop tôt, reste (et le
    // lien se dessinera en rouge).
    expect(out).toEqual({ c2: { startDate: '2026-09-11', endDate: '2026-09-12' } })
  })

  it('ce qui attend une tâche du second groupe suit aussi, de proche en proche', () => {
    const t = makeTask({ id: 't', startDate: '2026-09-11', endDate: '2026-09-11' })
    const out = pushSuccessors({ ...tout, t }, [...lien, makeDep('c2', 't')], { l2: { startDate: '2026-09-02', endDate: '2026-09-07' } })
    expect(out.t).toEqual({ startDate: '2026-09-13', endDate: '2026-09-13' })
  })

  it('un groupe qui attend une tâche, et une tâche qui attend un groupe', () => {
    const a = makeTask({ id: 'a', startDate: '2026-09-01', endDate: '2026-09-08' })
    const t = makeTask({ id: 't', startDate: '2026-09-06', endDate: '2026-09-06' })
    const out = pushSuccessors({ ...tout, a, t }, [makeDep('a', 'G2'), makeDep('G1', 't')], { l2: { startDate: '2026-09-02', endDate: '2026-09-06' } })
    expect(out.t).toEqual({ startDate: '2026-09-07', endDate: '2026-09-07' })
    const out2 = pushSuccessors({ ...tout, a, t }, [makeDep('a', 'G2')], { a: { startDate: '2026-09-01', endDate: '2026-09-09' } })
    expect(out2).toEqual({
      c1: { startDate: '2026-09-10', endDate: '2026-09-11' },
      c2: { startDate: '2026-09-13', endDate: '2026-09-14' },
    })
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

describe('groupes enchaînés : conflits, liens refusés, date de départ', () => {
  const G1 = makeTask({ id: 'G1', type: 'group' })
  const l1 = makeTask({ id: 'l1', parentId: 'G1', startDate: '2026-09-01', endDate: '2026-09-05' })
  const G2 = makeTask({ id: 'G2', type: 'group' })
  const c1 = makeTask({ id: 'c1', parentId: 'G2', startDate: '2026-09-04', endDate: '2026-09-07' })
  const tout = byId(G1, l1, G2, c1)

  it('un groupe qui commence avant la fin de celui qu’il attend est en conflit (empans des tâches)', () => {
    const dep = makeDep('G1', 'G2')
    expect(conflictingDependencies(tout, [dep]).has(dep.id)).toBe(true)
    expect(conflictingDependencies(byId(G1, l1, G2, { ...c1, startDate: '2026-09-06' }), [dep]).size).toBe(0)
  })

  it('refuse un lien entre un groupe et une de ses propres tâches', () => {
    expect(checkLink([], 'G1', 'l1', tout)).toEqual({ ok: false, reason: 'inside' })
    expect(checkLink([], 'l1', 'G1', tout)).toEqual({ ok: false, reason: 'inside' })
    expect(checkLink([], 'G1', 'G2', tout)).toEqual({ ok: true })
  })

  it('debutAuPlusTot : le lendemain de la fin du groupe attendu, null sans lien', () => {
    expect(debutAuPlusTot(tout, [makeDep('G1', 'G2')], 'G2')).toBe('2026-09-06')
    expect(debutAuPlusTot(tout, [], 'G2')).toBeNull()
  })
})
