import { create } from 'zustand'

/**
 * Les attentes en cours : une exportation qui se prépare, un import qui s'applique, une page qui
 * arrive. La pastille (`components/layout/Attente.tsx`) montre la plus récente. Une attente ne
 * s'affiche qu'au-delà d'un délai : ce qui est rapide ne clignote pas.
 */
interface EtatAttente {
  attentes: { id: number; message: string }[]
}

export const useAttente = create<EtatAttente>(() => ({ attentes: [] }))

let prochain = 1
/** Délai avant d'annoncer une attente, en millisecondes. */
export const DELAI_ATTENTE_MS = 300

/** Commence une attente ; rend la fonction qui la termine (sans effet si appelée deux fois). */
export function commencerAttente(message: string, delai = DELAI_ATTENTE_MS): () => void {
  const id = prochain++
  let finie = false
  const timer = setTimeout(() => {
    if (!finie) useAttente.setState((s) => ({ attentes: [...s.attentes, { id, message }] }))
  }, delai)
  return () => {
    if (finie) return
    finie = true
    clearTimeout(timer)
    useAttente.setState((s) => ({ attentes: s.attentes.filter((a) => a.id !== id) }))
  }
}

/**
 * Un travail long, annoncé s'il dure. `travail` est appelé TOUT DE SUITE, dans le même tour :
 * un geste qui exige l'activation de l'utilisateur (copier une image, partager) reste valide.
 */
export async function avecAttente<T>(message: string, travail: () => Promise<T>): Promise<T> {
  const fin = commencerAttente(message)
  try {
    return await travail()
  } finally {
    fin()
  }
}

/**
 * Le clic mène-t-il à une autre page de l'appli, chargée par le routeur ? Ni un autre site, ni
 * un téléchargement, ni un nouvel onglet, ni une ancre dans la même page, ni la page actuelle.
 */
export function versAutrePage(
  lien: { href: string; target?: string; download?: boolean },
  ici: string,
  touches: { meta?: boolean; ctrl?: boolean; shift?: boolean; alt?: boolean; bouton?: number } = {},
): boolean {
  if (touches.meta || touches.ctrl || touches.shift || touches.alt || (touches.bouton ?? 0) !== 0) return false
  if (lien.download || (lien.target && lien.target !== '_self')) return false
  let cible: URL
  let actuelle: URL
  try {
    actuelle = new URL(ici)
    cible = new URL(lien.href, actuelle)
  } catch {
    return false
  }
  if (cible.protocol !== 'http:' && cible.protocol !== 'https:') return false
  if (cible.origin !== actuelle.origin) return false
  return cible.pathname + cible.search !== actuelle.pathname + actuelle.search
}
