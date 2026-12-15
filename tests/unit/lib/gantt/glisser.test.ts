import { describe, expect, it } from 'vitest'
import { questionGlisser } from '@/lib/gantt/glisser'
import { makeDep, makeTask } from './fixtures'

const a = makeTask({ id: 'a', title: 'Montage', startDate: '2026-12-14', endDate: '2026-12-16' })
const b = makeTask({ id: 'b', title: 'Répétition', startDate: '2026-12-17', endDate: '2026-12-18' })
const c = makeTask({ id: 'c', title: 'Concert', startDate: '2026-12-19', endDate: '2026-12-19' })
const j = makeTask({ id: 'j', type: 'milestone', title: 'Ouverture', startDate: '2026-12-20', endDate: '2026-12-20' })
const tasks = { a, b, c, j }
const deps = [makeDep('a', 'b'), makeDep('b', 'c')]

describe('questionGlisser', () => {
  it('dit où la tâche atterrit, et combien de suivantes elle emmène', () => {
    const q = questionGlisser(tasks, deps, 'a', 'move', 2)!
    expect(q.message).toBe('Laisser « Montage » ici ?')
    expect(q.detail).toBe('Tâche du mer. 16 déc. au ven. 18 déc. (3 jours). 2 tâches qui en dépendent sont décalées avec elle.')
  })

  it('une seule suivante décalée se dit au singulier ; aucune, rien', () => {
    expect(questionGlisser(tasks, deps, 'b', 'move', 1)!.detail).toContain('Une tâche qui en dépend est décalée avec elle.')
    expect(questionGlisser(tasks, deps, 'c', 'move', 1)!.detail).toBe('Tâche le dim. 20 déc.')
  })

  it('un redimensionnement parle de durée', () => {
    const q = questionGlisser(tasks, deps, 'a', 'resize-end', -1)!
    expect(q.message).toBe('Garder la nouvelle durée de « Montage » ?')
    expect(q.detail).toBe('Tâche du lun. 14 déc. au mar. 15 déc. (2 jours).')
  })

  it('un jalon se dit au jour', () => {
    expect(questionGlisser(tasks, deps, 'j', 'move', 3)!.detail).toBe('Jalon le mer. 23 déc.')
  })

  it('rien à demander sans déplacement', () => {
    expect(questionGlisser(tasks, deps, 'a', 'move', 0)).toBeNull()
  })
})
