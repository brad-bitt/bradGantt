import { dessinerFrise, zoomPourDuree } from '@/lib/export/frise'
import { csvDuProjet, dateFr } from '@/lib/export/tableur'
import { contenuPresentation, LIGNES_PAR_DIAPO } from '@/lib/export/presentation'
import { echellePng } from '@/lib/export/image'
import { ordreDeLecture } from '@/lib/export/ordre'
import type { Member } from '@/lib/gantt/types'
import { makeTask } from '../gantt/fixtures'

const membres = [{ userId: 'u1', role: 'owner', displayName: 'Léo', email: 'x@example.test', avatarUrl: null, color: 'blue' }] as unknown as Member[]
const today = '2027-01-05'

function projet() {
  return {
    tasks: [
      makeTask({ id: 'g', type: 'group', title: 'Logistique', sortOrder: 1, parentId: null }),
      makeTask({ id: 'a', title: 'Réserver; "la" salle', parentId: 'g', sortOrder: 1, startDate: '2027-01-04', endDate: '2027-01-08', progress: 50, assigneeId: 'u1' }),
      makeTask({ id: 'b', title: 'Sono <pro>', parentId: 'g', sortOrder: 2, startDate: '2027-01-07', endDate: '2027-01-10', progress: 0, assigneeId: null }),
      makeTask({ id: 'j', type: 'milestone', title: 'Ouverture', parentId: null, sortOrder: 2, startDate: '2027-01-12', endDate: '2027-01-12', progress: 0 }),
      makeTask({ id: 'l', title: 'Budget', parentId: null, sortOrder: 0, startDate: '2026-12-01', endDate: '2026-12-10', progress: 20, assigneeId: 'u1' }),
    ],
    dependencies: [
      { id: 'd1', projectId: 'p', fromTaskId: 'a', toTaskId: 'b' },
      { id: 'd2', projectId: 'p', fromTaskId: 'b', toTaskId: 'j' },
    ],
  }
}

describe('ordre de lecture', () => {
  it('numérote le hors groupe d’abord, puis chaque groupe', () => {
    const { ordre, groupe } = ordreDeLecture(projet().tasks, projet().dependencies)
    expect(ordre.map((t) => t.id)).toEqual(['l', 'j', 'a', 'b'])
    expect(groupe.get('a')).toBe('Logistique')
  })
})

describe('frise autonome', () => {
  it('choisit le zoom sur la durée', () => {
    expect(zoomPourDuree(30)).toBe('day')
    expect(zoomPourDuree(100)).toBe('week')
    expect(zoomPourDuree(300)).toBe('month')
  })

  it('dessine un SVG sans variable CSS, titre et texte échappés, retard en rouge', () => {
    const f = dessinerFrise({ nom: 'Fête & co', ...projet(), today, jourJ: '2027-01-12' })
    expect(f.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(f.svg).not.toContain('var(--')
    expect(f.svg).toContain('Fête &amp; co')
    expect(f.svg).toContain('Sono &lt;pro&gt;')
    expect(f.svg).toContain('stroke="#C8321F"') // Budget, en retard
    expect(f.svg).toContain('Jour J')
    expect(f.largeur).toBeGreaterThan(260)
  })

  it('sans titre, la légende reste (la diapositive a son propre titre)', () => {
    const f = dessinerFrise({ nom: 'Fête', ...projet(), today, jourJ: null, titre: false })
    expect(f.svg).not.toContain('Fête')
    expect(f.svg).toContain('en retard')
  })

  it('recadre la frise sur le projet, sans le mois de marge du calcul', () => {
    const f = dessinerFrise({ nom: 'Fête', ...projet(), today, jourJ: null })
    // Du 1er déc. au 12 janv. au zoom semaine (12 px), plus 4 jours d'air de chaque côté.
    expect(f.zoom).toBe('week')
    expect(f.largeur).toBe(260 + (42 + 1 + 8) * 12)
  })

  it('sans cadre, ni titre ni légende', () => {
    const f = dessinerFrise({ nom: 'Fête', ...projet(), today, jourJ: null, cadre: false })
    expect(f.svg).not.toContain('Fête')
    expect(f.svg).not.toContain('en retard')
  })
})

describe('tableur', () => {
  it('écrit un CSV à la française, lisible par Excel', () => {
    const csv = csvDuProjet({ ...projet(), members: membres, today })
    expect(csv.startsWith('﻿N°;Groupe;Tâche;Type;Début;Fin')).toBe(true)
    const lignes = csv.trim().split('\r\n')
    expect(lignes).toHaveLength(5)
    expect(lignes[1]).toBe('1;;Budget;Tâche;01/12/2026;10/12/2026;10;20;en retard;Léo;;')
    expect(lignes[2]).toBe('2;;Ouverture;Jalon;12/01/2027;12/01/2027;0;;à venir;;4;')
    expect(lignes[3]).toBe('3;Logistique;"Réserver; ""la"" salle";Tâche;04/01/2027;08/01/2027;5;50;en cours;Léo;;')
    expect(lignes[4]).toContain(';à venir;;3;')
    expect(dateFr('2027-03-09')).toBe('09/03/2027')
  })
})

describe('date à confirmer dans les exports', () => {
  const flou = () => {
    const p = projet()
    p.tasks = p.tasks.map((t) => (t.id === 'j' || t.id === 'b' ? { ...t, aConfirmer: true } : t))
    return p
  }
  it('le tableur a une colonne « Date à confirmer »', () => {
    const lignes = csvDuProjet({ ...flou(), members: membres, today }).trim().split('\r\n')
    expect(lignes[0].endsWith(';Date à confirmer')).toBe(true)
    expect(lignes[2].endsWith(';oui')).toBe(true)
    expect(lignes[1].endsWith(';')).toBe(true)
  })
  it('la frise hachure la barre, creuse le losange et l’explique dans la légende', () => {
    const { svg } = dessinerFrise({ nom: 'Fête', ...flou(), today, jourJ: null })
    expect(svg).toContain('url(#hachures-0)')
    expect(svg).toContain('stroke-dasharray="3 2"')
    expect(svg).toContain('~ date à confirmer')
    expect(svg).toContain('~ Ouverture')
    const net = dessinerFrise({ nom: 'Fête', ...projet(), today, jourJ: null }).svg
    expect(net).not.toContain('hachures')
    expect(net).not.toContain('date à confirmer')
  })
  it('la présentation met un « ~ » devant la date et le signale', () => {
    const c = contenuPresentation({ nom: 'Fête', ...flou(), members: membres, today, jourJ: null })
    expect(c.jalons[0].date).toBe('~ 12 janv. 2027')
    expect(c.planning[0].find((l) => l.tache === 'Sono <pro>')?.debut).toBe('~ 7 janv. 2027')
    expect(c.attention).toContain('Dates à confirmer : Ouverture, Sono <pro>')
  })
})

describe('présentation', () => {
  it('résume le projet en chiffres, jalons, tâches et points d’attention', () => {
    const c = contenuPresentation({ nom: 'Fête', ...projet(), members: membres, today, jourJ: '2027-01-12' })
    expect(c.titre).toBe('Fête')
    expect(c.sousTitre).toContain('point au 5 janv. 2027')
    expect(c.chiffres.map((x) => x.libelle)).toEqual(['avancement', 'tâches', 'en retard', 'jour J, 12 janv. 2027'])
    expect(c.chiffres[2]).toMatchObject({ valeur: '1', alerte: true })
    expect(c.chiffres[3].valeur).toBe('J-7')
    expect(c.jalons).toEqual([{ titre: 'Ouverture', date: '12 janv. 2027', statut: 'à venir' }])
    expect(c.planning).toHaveLength(1)
    expect(c.planning[0].map((l) => l.numero)).toEqual([1, 3, 4])
    expect(c.planning[0][0].retard).toBe(true)
    expect(c.attention).toEqual([
      'En retard : Budget (fin prévue le 10 déc. 2026, 20 %)',
      'Sono <pro> commence avant la fin de Réserver; "la" salle',
      'Jalon proche : Ouverture, le 12 janv. 2027',
      '1 tâche sans responsable',
    ])
  })

  it('coupe un long planning en plusieurs diapositives', () => {
    const tasks = Array.from({ length: LIGNES_PAR_DIAPO + 3 }, (_, i) =>
      makeTask({ id: `t${i}`, title: `T${i}`, parentId: null, sortOrder: i, startDate: '2027-02-01', endDate: '2027-02-03', progress: 0 }))
    const c = contenuPresentation({ nom: 'Long', tasks, dependencies: [], members: [], today, jourJ: null })
    expect(c.planning.map((p) => p.length)).toEqual([LIGNES_PAR_DIAPO, 3])
  })
})

describe('image', () => {
  it('double la taille tant que le téléphone peut la dessiner', () => {
    expect(echellePng(1600, 800)).toBe(2)
    expect(echellePng(6000, 3000)).toBeLessThan(2)
    expect(6000 * 3000 * echellePng(6000, 3000) ** 2).toBeLessThanOrEqual(16_000_001)
  })
})

describe('nom de fichier', () => {
  it('retire accents et caractères refusés, garde le reste', async () => {
    const { nomDeFichier } = await import('@/components/gantt/MenuExporter')
    expect(nomDeFichier('Festival Lumières 2027')).toBe('Festival Lumieres 2027')
    expect(nomDeFichier('Été : plan/v2 🎉')).toBe('Ete plan v2')
    expect(nomDeFichier('🎉')).toBe('projet')
  })
})
