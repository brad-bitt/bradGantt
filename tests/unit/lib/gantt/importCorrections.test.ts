import { resumePourAvis, refDe } from '@/lib/gantt/resumeAvis'
import { appliquerImport, lireCorrections, planifierImport, type CommandesImport } from '@/lib/gantt/importCorrections'
import type { Member } from '@/lib/gantt/types'
import { makeTask } from './fixtures'

const ID = {
  g: '11111111-0000-0000-0000-000000000000',
  a: 'aaaaaaaa-0000-0000-0000-000000000000',
  b: 'bbbbbbbb-0000-0000-0000-000000000000',
  j: 'cccccccc-0000-0000-0000-000000000000',
  l: 'dddddddd-0000-0000-0000-000000000000',
}
const membres = [
  { userId: 'u1', role: 'owner', displayName: 'Léo', email: 'x@example.test', avatarUrl: null, color: 'blue' },
  { userId: 'u2', role: 'editor', displayName: 'Camille', email: 'y@example.test', avatarUrl: null, color: 'rose' },
] as unknown as Member[]

const tasks = [
  makeTask({ id: ID.g, type: 'group', title: 'Logistique', sortOrder: 1, parentId: null }),
  makeTask({ id: ID.a, title: 'Réserver la salle', parentId: ID.g, sortOrder: 1, startDate: '2027-01-04', endDate: '2027-01-08', progress: 50, assigneeId: 'u1' }),
  makeTask({ id: ID.b, title: 'Sono', parentId: ID.g, sortOrder: 2, startDate: '2027-01-09', endDate: '2027-01-10', progress: 0, assigneeId: null }),
  makeTask({ id: ID.j, type: 'milestone', title: 'Ouverture', parentId: null, sortOrder: 2, startDate: '2027-01-12', endDate: '2027-01-12', progress: 0 }),
  makeTask({ id: ID.l, title: 'Budget', parentId: null, sortOrder: 0, startDate: '2026-12-01', endDate: '2026-12-10', progress: 20, assigneeId: 'u1' }),
]
const dependencies = [
  { id: 'd1', projectId: 'p', fromTaskId: ID.a, toTaskId: ID.b },
  { id: 'd2', projectId: 'p', fromTaskId: ID.b, toTaskId: ID.j },
]
const etat = { tasks, dependencies, members: membres }
const exporte = () => resumePourAvis({ projectName: 'Fête', tasks, dependencies, members: membres, today: '2027-01-05', jourJ: null })
const importer = (texte: string) => planifierImport(lireCorrections(texte), etat)

/** Remplace une ligne du tableau, repérée par sa Réf. */
function remplacerLigne(texte: string, id: string, ligne: string) {
  return texte.split('\n').map((l) => (l.includes(`| ${refDe(id)} |`) ? ligne : l)).join('\n')
}

describe('importer des corrections', () => {
  it('lit le planning sous les explications : « Pourquoi ces corrections » n’ajoute rien', () => {
    const explications = [
      '## Pourquoi ces corrections', '',
      '1. **Ce qui va bien** : le budget est posé tôt, à garder.',
      '2. **Ce qui ne va pas** : la sono est trop courte.',
      '- #3 Sono : passe à 3 jours, le montage prend une journée de plus.', '',
    ].join('\n')
    const plan = importer(explications + '\n' + exporte())
    expect(plan.creations).toHaveLength(0)
    expect(plan.modifications).toHaveLength(0)
    expect(plan.suppressions).toHaveLength(0)
    expect(plan.avertissements).toHaveLength(0)
  })

  it('lit un planning dans un bloc de code, avec des questions et réponses avant', () => {
    const texte = ['## Questions', '', '1. Le jour J est-il fixe ? Par défaut : oui.', '', '```markdown', exporte(), '```', ''].join('\n')
    const plan = importer(texte)
    expect(plan.total).toBe(0)
    expect(plan.avertissements).toEqual([])
  })

  it('le texte exporté, réimporté tel quel, ne change rien', () => {
    const plan = importer(exporte())
    expect(plan.total).toBe(0)
    expect(plan.avertissements).toEqual([])
  })

  it('lit dates, avancement, responsable et nom corrigés', () => {
    const texte = remplacerLigne(exporte(), ID.a, `| 3 | ${refDe(ID.a)} | Réserver la grande salle | tâche | 2027-01-04 | 2027-01-12 | 9 j | 80 % | Camille | — |`)
    const plan = importer(texte)
    expect(plan.modifications).toHaveLength(1)
    expect(plan.modifications[0].patch).toEqual({ title: 'Réserver la grande salle', endDate: '2027-01-12', progress: 80, assigneeId: 'u2' })
    expect(plan.modifications[0].details).toEqual([
      'nom : « Réserver la salle » → « Réserver la grande salle »',
      'fin : 2027-01-08 → 2027-01-12',
      'avancement : 50 % → 80 %',
      'responsable : Léo → Camille',
    ])
  })

  it('crée une tâche sans Réf, dans un groupe neuf, et la lie par son numéro', () => {
    const texte = exporte().replace('## Pour renvoyer', [
      '### Communication', '',
      '| # | Réf | Tâche | Type | Début | Fin | Durée | Avancement | Responsable | Dépend de |',
      '|---|---|---|---|---|---|---|---|---|---|',
      '| 5 |  | Affiche | tâche | 2027-01-02 | 2027-01-06 | 5 j | 0 % | Camille | #1 |',
      '', '## Pour renvoyer',
    ].join('\n'))
    const plan = importer(texte)
    expect(plan.groupesACreer).toEqual([{ titre: 'Communication', debut: '2027-01-02', fin: '2027-01-06' }])
    expect(plan.creations).toMatchObject([{ titre: 'Affiche', type: 'task', debut: '2027-01-02', fin: '2027-01-06', assigneeId: 'u2', parentId: 'groupe:communication' }])
    expect(plan.liensAjoutes).toEqual([{ de: ID.l, vers: 'nouvelle:0', libelle: 'Budget → Affiche' }])
  })

  describe('date à confirmer', () => {
    const floues = tasks.map((t) => (t.id === ID.j ? { ...t, aConfirmer: true } : t))
    const exporteFlou = () => resumePourAvis({ projectName: 'Fête', tasks: floues, dependencies, members: membres, today: '2027-01-05', jourJ: null })

    it('s’exporte avec un « ~ » devant le début, se signale en bref, et se réimporte sans rien changer', () => {
      const texte = exporteFlou()
      expect(texte).toContain('| jalon | ~2027-01-12 |')
      expect(texte).toContain('- Dates à confirmer (marquées « ~ ») : #2 Ouverture')
      expect(texte).toContain('Un « ~ » collé devant la date de début')
      const plan = planifierImport(lireCorrections(texte), { tasks: floues, dependencies, members: membres })
      expect(plan.total).toBe(0)
      expect(plan.avertissements).toEqual([])
    })

    it('retirer le « ~ » confirme la date, l’ajouter la rend provisoire', () => {
      let texte = exporteFlou().replace('~2027-01-12', '2027-01-12')
      texte = remplacerLigne(texte, ID.b, `| 4 | ${refDe(ID.b)} | Sono | tâche | ~ 2027-01-09 | 2027-01-10 | 2 j | 0 % | — | #3 |`)
      const plan = planifierImport(lireCorrections(texte), { tasks: floues, dependencies, members: membres })
      expect(plan.modifications).toEqual([
        expect.objectContaining({ taskId: ID.j, patch: { aConfirmer: false }, details: ['date confirmée'] }),
        expect.objectContaining({ taskId: ID.b, patch: { aConfirmer: true }, details: ['date à confirmer'] }),
      ])
    })

    it('une tâche neuve peut naître à confirmer', () => {
      const texte = exporte().replace('## Pour renvoyer', '### Logistique\n\n| # | Réf | Tâche | Type | Début | Fin |\n|---|---|---|---|---|---|\n| 8 |  | Balances | tâche | ≈2027-01-11 | 2027-01-12 |\n\n## Pour renvoyer')
      expect(importer(texte).creations).toMatchObject([{ titre: 'Balances', debut: '2027-01-11', aConfirmer: true }])
    })
  })

  describe('garde-fou contre le double import', () => {
    const nouvelles = (lignes: string[], groupe = 'Logistique') => exporte().replace('## Pour renvoyer', [
      `### ${groupe}`, '',
      '| # | Réf | Tâche | Type | Début | Fin | Durée | Avancement | Responsable | Dépend de |',
      '|---|---|---|---|---|---|---|---|---|---|',
      ...lignes, '', '## Pour renvoyer',
    ].join('\n'))

    it('ne recrée pas une tâche sans Réf qui existe déjà dans le même groupe, et la relie quand même', () => {
      const plan = importer(nouvelles([
        '| 8 |  | sono | tâche | 2027-01-09 | 2027-01-10 | 2 j | 0 % | — | — |',
        '| 9 |  | Balances | tâche | 2027-01-11 | 2027-01-11 | 1 j | 0 % | — | #8 |',
      ]))
      expect(plan.creations.map((c) => c.titre)).toEqual(['Balances'])
      expect(plan.liensAjoutes).toEqual([{ de: ID.b, vers: 'nouvelle:0', libelle: 'Sono → Balances' }])
      expect(plan.avertissements).toEqual(['« sono » : existe déjà dans « Logistique », pas recréée (correction déjà importée ?). Pour la modifier, garde sa Réf.'])
    })

    it('importer deux fois la même correction ne crée rien la seconde fois', () => {
      const texte = nouvelles(['| 8 |  | Affiche | tâche | 2027-01-02 | 2027-01-06 | 5 j | 0 % | Camille | #1 |'], 'Communication')
      expect(importer(texte).creations).toHaveLength(1)
      // L'état après le premier import : le groupe et la tâche existent.
      const apres = [...tasks,
        makeTask({ id: 'eeeeeeee-0000-0000-0000-000000000000', type: 'group', title: 'Communication', parentId: null, sortOrder: 3 }),
        makeTask({ id: 'ffffffff-0000-0000-0000-000000000000', title: 'Affiche', parentId: 'eeeeeeee-0000-0000-0000-000000000000', startDate: '2027-01-02', endDate: '2027-01-06' }),
      ]
      const deps = [...dependencies, { id: 'd3', projectId: 'p', fromTaskId: ID.l, toTaskId: 'ffffffff-0000-0000-0000-000000000000' }]
      const second = planifierImport(lireCorrections(texte), { tasks: apres, dependencies: deps, members: membres })
      expect(second.groupesACreer).toEqual([])
      expect(second.creations).toEqual([])
      expect(second.liensAjoutes).toEqual([])
    })

    it('crée quand même une tâche du même nom dans un autre groupe', () => {
      const plan = importer(nouvelles(['| 8 |  | Sono | tâche | 2027-01-09 | 2027-01-10 | 2 j | 0 % | — | — |'], 'Communication'))
      expect(plan.creations.map((c) => c.titre)).toEqual(['Sono'])
    })

    it('la même ligne deux fois dans le texte n’en crée qu’une', () => {
      const plan = importer(nouvelles([
        '| 8 |  | Balances | tâche | 2027-01-11 | 2027-01-11 | 1 j | 0 % | — | — |',
        '| 9 |  | Balances | tâche | 2027-01-11 | 2027-01-11 | 1 j | 0 % | — | — |',
      ]))
      expect(plan.creations).toHaveLength(1)
      expect(plan.avertissements).toEqual(['« Balances » : deux fois dans le texte, une seule créée.'])
    })

    it('un nom libéré par un renommage dans le texte peut être repris', () => {
      let texte = remplacerLigne(exporte(), ID.b, `| 4 | ${refDe(ID.b)} | Micro | tâche | 2027-01-09 | 2027-01-10 | 2 j | 0 % | — | #3 |`)
      texte = texte.replace('## Pour renvoyer', '### Logistique\n\n| # | Réf | Tâche | Type | Début | Fin |\n|---|---|---|---|---|---|\n| 8 |  | Sono | tâche | 2027-01-11 | 2027-01-12 |\n\n## Pour renvoyer')
      expect(importer(texte).creations.map((c) => c.titre)).toEqual(['Sono'])
    })
  })

  it('supprime seulement ce qui est marqué « supprimer », jamais ce qui manque', () => {
    const lignes = exporte().split('\n').filter((l) => !l.includes(`| ${refDe(ID.l)} |`))
    const sansBudget = lignes.join('\n')
    expect(importer(sansBudget).suppressions).toEqual([])
    const texte = remplacerLigne(exporte(), ID.b, `| 4 | ${refDe(ID.b)} | Sono | supprimer | 2027-01-09 | 2027-01-10 | 2 j | 0 % | — | #3 |`)
    const plan = importer(texte)
    expect(plan.suppressions).toEqual([{ taskId: ID.b, titre: 'Sono' }])
    // Ouverture dépendait de Sono : ce lien part avec la tâche, il n'est pas « retiré » en plus.
    expect(plan.liensRetires).toEqual([])
  })

  it('remplace les liens d’une ligne par ceux de « Dépend de »', () => {
    const texte = remplacerLigne(exporte(), ID.j, `| 2 | ${refDe(ID.j)} | Ouverture | jalon | 2027-01-12 | — | — | — | — | #1, #3 |`)
    const plan = importer(texte)
    expect(plan.liensRetires).toEqual([{ depId: 'd2', libelle: 'Sono → Ouverture' }])
    expect(plan.liensAjoutes.map((l) => l.libelle)).toEqual(['Budget → Ouverture', 'Réserver la salle → Ouverture'])
  })

  it('déplace une tâche sous un autre groupe', () => {
    const lignes = exporte().split('\n')
    const ligneBudget = lignes.find((l) => l.includes(`| ${refDe(ID.l)} |`))!
    const sans = lignes.filter((l) => l !== ligneBudget).join('\n')
    const texte = sans.replace(`| 4 | ${refDe(ID.b)} |`, `${ligneBudget}\n| 4 | ${refDe(ID.b)} |`)
    const plan = importer(texte)
    expect(plan.modifications).toEqual([expect.objectContaining({ taskId: ID.l, patch: { parentId: ID.g }, details: ['groupe : hors groupe → Logistique'] })])
  })

  it('avertit au lieu de deviner : date illisible, personne inconnue, Réf introuvable', () => {
    let texte = remplacerLigne(exporte(), ID.a, `| 3 | ${refDe(ID.a)} | Réserver la salle | tâche | 4 janvier | 2027-01-08 | 5 j | 50 % | Zoé | — |`)
    texte = texte.replace('## Pour renvoyer', '### Logistique\n\n| # | Réf | Tâche | Type | Début | Fin |\n|---|---|---|---|---|---|\n| 9 | 0f0f0f0f | Fantôme | tâche | 2027-02-01 | 2027-02-02 |\n\n## Pour renvoyer')
    const plan = importer(texte)
    expect(plan.avertissements).toEqual([
      '« Réserver la salle » : date « 4 janvier » illisible (attendu AAAA-MM-JJ), ignorée.',
      '« Réserver la salle » : « Zoé » n’est pas membre du projet, responsable inchangé.',
      '« Fantôme » : Réf 0f0f0f0f introuvable dans ce projet (supprimée entre-temps ?), ligne ignorée.',
    ])
    expect(plan.modifications).toEqual([])
  })

  it('dit qu’un texte sans tableau ne contient rien', () => {
    expect(importer('Bonjour, voici mon avis : c’est très bien.').avertissements).toEqual(['Aucun tableau de tâches reconnu dans le texte collé.'])
  })
})

describe('appliquer l’import', () => {
  it('crée groupe puis tâche, relie, modifie, supprime, dans cet ordre', async () => {
    const journal: string[] = []
    let n = 0
    const cmd: CommandesImport = {
      createTask: async (t) => { journal.push(`créer ${t.type} ${t.title} dans ${t.parentId ?? 'rien'}`); return { id: `neuf${++n}` } },
      updateTask: async (id, p) => { journal.push(`modifier ${id} ${JSON.stringify(p)}`); return true },
      deleteTask: async (id) => { journal.push(`supprimer ${id}`); return true },
      linkTasks: async (a, b) => { journal.push(`lier ${a} → ${b}`); return true },
      unlinkTasks: async (d) => { journal.push(`délier ${d}`); return true },
    }
    let texte = exporte().replace('## Pour renvoyer', [
      '### Communication', '',
      '| # | Réf | Tâche | Type | Début | Fin | Durée | Avancement | Responsable | Dépend de |',
      '|---|---|---|---|---|---|---|---|---|---|',
      '| 5 |  | Affiche | tâche | 2027-01-02 | 2027-01-06 | 5 j | 0 % | — | #1 |',
      '', '## Pour renvoyer',
    ].join('\n'))
    texte = remplacerLigne(texte, ID.b, `| 4 | ${refDe(ID.b)} | Sono | supprimer | 2027-01-09 | 2027-01-10 | 2 j | 0 % | — | #3 |`)
    texte = remplacerLigne(texte, ID.l, `| 1 | ${refDe(ID.l)} | Budget | tâche | 2026-12-01 | 2026-12-10 | 10 j | 100 % | Léo | — |`)
    const plan = importer(texte)
    const r = await appliquerImport(plan, cmd)
    expect(r).toEqual({ reussis: 5, echecs: 0 })
    expect(journal).toEqual([
      'créer group Communication dans rien',
      'créer task Affiche dans neuf1',
      `modifier ${ID.l} {"progress":100}`,
      `lier ${ID.l} → neuf2`,
      `supprimer ${ID.b}`,
    ])
  })
})
