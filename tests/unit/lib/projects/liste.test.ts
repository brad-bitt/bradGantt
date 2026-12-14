import { describe, expect, it } from 'vitest'
import { estTermine, rangerProjets } from '@/lib/projects/liste'

const p = (id: string, name: string, taskCount: number, progress: number) => ({ id, name, summary: { taskCount, progress } })
const projets = [p('a', 'Déménagement', 4, 50), p('b', 'Mariage', 6, 100), p('c', 'Vide', 0, 0), p('d', 'Démo', 2, 10)]

describe('liste des projets', () => {
  it('un projet est terminé quand toutes ses tâches sont à 100 %', () => {
    expect(estTermine(projets[1])).toBe(true)
    expect(estTermine(projets[2])).toBe(false)
  })
  it('sépare en cours et terminés, cherche sans accents, épingle en tête', () => {
    expect(rangerProjets(projets, { onglet: 'en-cours', recherche: '', epingles: ['d'] }).map((x) => x.id)).toEqual(['d', 'a', 'c'])
    expect(rangerProjets(projets, { onglet: 'termines', recherche: '', epingles: [] }).map((x) => x.id)).toEqual(['b'])
    expect(rangerProjets(projets, { onglet: 'en-cours', recherche: 'DEM', epingles: [] }).map((x) => x.id)).toEqual(['a', 'd'])
  })
})
