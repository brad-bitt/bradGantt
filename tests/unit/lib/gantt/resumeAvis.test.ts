import { resumePourAvis } from '@/lib/gantt/resumeAvis'
import { makeTask } from './fixtures'
import type { Member } from '@/lib/gantt/types'

const membres: Member[] = [
  { userId: 'u1', role: 'owner', displayName: 'Léo', email: 'x@example.test', avatarUrl: null, color: 'blue' } as Member,
]

function projet() {
  const groupe = makeTask({ id: 'g', type: 'group', title: 'Logistique', sortOrder: 1, parentId: null })
  const a = makeTask({ id: 'a', title: 'Réserver | la salle', parentId: 'g', sortOrder: 1, startDate: '2027-01-04', endDate: '2027-01-08', progress: 50, assigneeId: 'u1', notes: 'code 1234' })
  const b = makeTask({ id: 'b', title: 'Sono', parentId: 'g', sortOrder: 2, startDate: '2027-01-07', endDate: '2027-01-10', progress: 0, assigneeId: null })
  const j = makeTask({ id: 'j', type: 'milestone', title: 'Ouverture', parentId: null, sortOrder: 2, startDate: '2027-01-12', endDate: '2027-01-12', progress: 0 })
  const libre = makeTask({ id: 'l', title: 'Budget', parentId: null, sortOrder: 0, startDate: '2026-12-01', endDate: '2026-12-10', progress: 20 })
  return resumePourAvis({
    projectName: 'Festival',
    tasks: [groupe, a, b, j, libre],
    dependencies: [
      { id: 'd1', projectId: 'p', fromTaskId: 'a', toTaskId: 'b' },
      { id: 'd2', projectId: 'p', fromTaskId: 'b', toTaskId: 'j' },
    ],
    members: membres,
    today: '2027-01-05',
    jourJ: '2027-01-12',
  })
}

describe('resumePourAvis', () => {
  it('résume le projet : période, jour J, comptes, retards', () => {
    const t = projet()
    expect(t).toContain('# Diagramme de Gantt : Festival')
    // La consigne est dans le texte lui-même : une conversation neuve sait quoi en faire.
    expect(t).toContain('> **À qui relit ce planning** : donne ton avis')
    expect(t).toContain('renvoie le planning corrigé dans ce même format')
    // Une correction sans explication ne s'apprend pas : le relecteur dit toujours pourquoi.
    expect(t).toContain('Explique toujours tes corrections : ce qui allait')
    expect(t).toContain('« ## Pourquoi ces corrections »')
    expect(t).toContain('**Ce qui va bien**')
    expect(t).toContain('**Ce qui ne va pas**')
    expect(t).toContain('**Les corrections, une par une**')
    expect(t).toContain('- Période : 2026-12-01 → 2027-01-12 (43 jours)')
    expect(t).toContain('- Jour J : 2027-01-12 (dans 7 jours)')
    expect(t).toContain('- 3 tâches, 1 jalon, 1 groupe, 2 dépendances')
    expect(t).toContain('- En retard : #1 Budget')
    expect(t).toContain('- Sans responsable : 2 tâches')
  })

  it('range les tâches par groupe, numérotées dans l’ordre où le texte se lit, avec leurs dépendances', () => {
    const t = projet()
    expect(t).toContain('### Hors groupe')
    expect(t).toContain('### Logistique')
    expect(t).toContain('| 3 | a | Réserver / la salle | tâche | 2027-01-04 | 2027-01-08 | 5 j | 50 % | Léo | — |')
    expect(t).toContain('| 4 | b | Sono | tâche | 2027-01-07 | 2027-01-10 | 4 j | 0 % | — | #3 |')
    expect(t).toContain('| 2 | j | Ouverture | jalon | 2027-01-12 | — | — | — | — | #4 |')
    expect(t.indexOf('| 1 | Budget')).toBeLessThan(t.indexOf('### Logistique'))
  })

  it('signale une dépendance qui se chevauche, et ne livre pas les notes', () => {
    const t = projet()
    expect(t).toContain('#4 Sono commence le 2027-01-07, avant la fin de #3 Réserver | la salle (2027-01-08)')
    expect(t).toContain('1 tâche a des notes (non incluses)')
    expect(t).not.toContain('1234')
  })

  it('dit qu’un projet vide est vide', () => {
    const t = resumePourAvis({ projectName: 'Vide', tasks: [], dependencies: [], members: [], today: '2027-01-01', jourJ: null })
    expect(t).toContain('Aucune tâche')
  })
})
