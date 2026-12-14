/** Ce qu'il faut savoir d'un projet pour le ranger dans la liste. */
export interface ProjetRangeable {
  id: string
  name: string
  summary: { taskCount: number; progress: number }
}

export const CLE_EPINGLES = 'bradgantt:projets-epingles'

/** Terminé : au moins une tâche, et toutes à 100 %. Rien n'est stocké, tout se déduit. */
export function estTermine(p: ProjetRangeable): boolean {
  return p.summary.taskCount > 0 && p.summary.progress >= 100
}

const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/**
 * Les projets d'un onglet (« en cours » ou « terminés »), filtrés par la recherche (sans accents
 * ni casse), les épinglés en tête dans l'ordre d'origine.
 */
export function rangerProjets<T extends ProjetRangeable>(
  projets: T[],
  { onglet, recherche, epingles }: { onglet: 'en-cours' | 'termines'; recherche: string; epingles: string[] },
): T[] {
  const q = sansAccents(recherche.trim())
  const garde = projets.filter((p) => (onglet === 'termines') === estTermine(p) && (!q || sansAccents(p.name).includes(q)))
  const epingle = new Set(epingles)
  return [...garde.filter((p) => epingle.has(p.id)), ...garde.filter((p) => !epingle.has(p.id))]
}
