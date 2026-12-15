import { describe, expect, it } from 'vitest'
import { detailsHistorique, phraseHistorique, rangerHistorique, type EntreeHistorique } from '@/lib/gantt/historique'

const e = (p: Partial<EntreeHistorique>): EntreeHistorique => ({
  id: 1, auteurId: 'a', auteurNom: 'Léo', action: 'modifiee', typeTache: 'task', titre: 'Réserver le lieu', details: {}, createdAt: '2026-12-15T14:30:00', ...p,
})

describe('historique en phrases', () => {
  it('dit la création, avec ses dates et son groupe', () => {
    const c = e({ action: 'creee', details: { debut: '2027-01-04', fin: '2027-03-05', groupe: 'Organisation' } })
    expect(phraseHistorique(c)).toBe('a créé la tâche « Réserver le lieu »')
    expect(detailsHistorique(c)).toEqual(['du 4 janv. 2027 au 5 mars 2027, dans « Organisation »'])
  })

  it('nomme un jalon et un groupe', () => {
    expect(phraseHistorique(e({ action: 'creee', typeTache: 'milestone', titre: 'Jour J' }))).toBe('a créé le jalon « Jour J »')
    expect(phraseHistorique(e({ action: 'supprimee', typeTache: 'group', titre: 'Logistique' }))).toBe('a supprimé le groupe « Logistique »')
  })

  it('détaille une modification, de quoi à quoi', () => {
    const m = e({ details: { debut: ['2027-01-01', '2026-12-01'], responsable: [null, 'Léo Peyré'], groupe: [null, 'Logistique'], notes: true } })
    expect(detailsHistorique(m)).toEqual([
      'Début : 1 janv. 2027 → 1 déc. 2026',
      'Responsable : personne → Léo Peyré',
      'Groupe : hors groupe → « Logistique »',
      'Compte rendu modifié',
    ])
  })

  it('dit qu’une date passe à confirmer, puis qu’elle est confirmée', () => {
    expect(detailsHistorique(e({ details: { a_confirmer: [false, true] } }))).toEqual(['Date passée « à confirmer »'])
    expect(detailsHistorique(e({ details: { a_confirmer: [true, false] } }))).toEqual(['Date confirmée'])
  })

  it('dit les liens', () => {
    expect(phraseHistorique(e({ action: 'lien_ajoute', details: { de: 'Lieu', vers: 'Jour J' } }))).toBe('a relié « Lieu » à « Jour J »')
    expect(phraseHistorique(e({ action: 'lien_retire', details: { de: 'Lieu', vers: 'Jour J' } }))).toBe('a retiré le lien « Lieu » → « Jour J »')
  })
})

describe('rangerHistorique', () => {
  const maintenant = new Date('2026-12-15T18:00:00')

  it('range par jour, puis par geste (même personne, moins de deux minutes)', () => {
    const jours = rangerHistorique([
      e({ id: 5, createdAt: '2026-12-15T14:31:30' }),
      e({ id: 4, createdAt: '2026-12-15T14:30:00' }),
      e({ id: 3, auteurId: 'b', auteurNom: 'Inès', createdAt: '2026-12-15T14:29:50' }),
      e({ id: 2, createdAt: '2026-12-14T09:00:00' }),
      e({ id: 1, createdAt: '2026-11-02T09:00:00' }),
    ], maintenant)
    expect(jours.map((j) => j.titre)).toEqual(['Aujourd’hui', 'Hier', 'Lundi 2 novembre'])
    expect(jours[0].lots.map((l) => [l.auteurNom, l.entrees.length])).toEqual([['Léo', 2], ['Inès', 1]])
  })

  it('sépare deux gestes éloignés de la même personne', () => {
    const jours = rangerHistorique([
      e({ id: 2, createdAt: '2026-12-15T15:00:00' }),
      e({ id: 1, createdAt: '2026-12-15T14:00:00' }),
    ], maintenant)
    expect(jours[0].lots).toHaveLength(2)
  })
})
