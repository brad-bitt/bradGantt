/**
 * Mise à jour de l'appli restée ouverte. Le service worker ne garde rien en cache : une mise en
 * prod n'arrive donc qu'au rechargement — et l'appli de l'écran d'accueil d'un iPhone reste en
 * mémoire des jours. On compare la version gravée au build à celle que sert le serveur.
 */
export const VERSION_ICI = process.env.NEXT_PUBLIC_VERSION ?? 'dev'

/** Toutes les 30 minutes au premier plan, en plus de chaque retour dans l'appli. */
export const INTERVALLE_VERIFICATION_MS = 30 * 60 * 1000

/** Une version neuve se propose seulement entre deux vraies versions (jamais en dev). */
export function estNouvelle(ici: string, enLigne: string | null | undefined): boolean {
  if (!enLigne || ici === 'dev' || enLigne === 'dev') return false
  return enLigne !== ici
}

/** La version en ligne, ou `null` hors réseau : une panne ne propose rien. */
export async function lireVersionEnLigne(): Promise<string | null> {
  try {
    const res = await fetch('/api/version', { cache: 'no-store' })
    if (!res.ok) return null
    const json = (await res.json()) as { version?: unknown }
    return typeof json.version === 'string' ? json.version : null
  } catch {
    return null
  }
}

/**
 * Recharger sans prévenir n'est permis qu'en quittant l'appli, et jamais au milieu d'une
 * saisie : une fenêtre ouverte ou un champ actif attendent la sortie suivante.
 */
export function saisieEnCours(doc: Document = document): boolean {
  if (doc.querySelector('[role="dialog"], [role="alertdialog"]')) return true
  const actif = doc.activeElement as HTMLElement | null
  if (!actif) return false
  return actif.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(actif.tagName)
}
