import { create } from 'zustand'

/**
 * Confirmation d'un geste destructif, dans une fenêtre de l'appli et JAMAIS par
 * `window.confirm` : dans l'appli installée sur un téléphone, la boîte du navigateur peut être
 * ignorée sans un mot (elle rend `false`), et « Supprimer » ne faisait alors plus rien du tout —
 * ni suppression, ni message. `confirmer` rend une promesse ; `ConfirmHost`, monté une fois dans
 * le layout racine, affiche la fenêtre et la résout.
 */
export interface DemandeConfirmation {
  message: string
  confirmLabel: string
  /** Libellé du refus : « Annuler » par défaut, « Remettre » quand le refus défait un geste. */
  annulerLabel: string
  /** `danger` : bouton rouge, pour ce qui détruit ; `neutre` : bouton d'encre, pour un choix. */
  ton: 'danger' | 'neutre'
  detail?: string
  resolve: (ok: boolean) => void
}

export const useConfirmStore = create<{ demande: DemandeConfirmation | null }>(() => ({ demande: null }))

export function confirmer(
  message: string,
  {
    confirmLabel = 'Supprimer',
    annulerLabel = 'Annuler',
    ton = 'danger',
    detail = 'Cette action est définitive.',
  }: { confirmLabel?: string; annulerLabel?: string; ton?: 'danger' | 'neutre'; detail?: string } = {},
): Promise<boolean> {
  // Une seule question à la fois : une nouvelle demande vaut refus de la précédente.
  useConfirmStore.getState().demande?.resolve(false)
  return new Promise((resolve) => {
    useConfirmStore.setState({ demande: { message, confirmLabel, annulerLabel, ton, detail, resolve } })
  })
}

export function repondre(ok: boolean) {
  const demande = useConfirmStore.getState().demande
  if (!demande) return
  useConfirmStore.setState({ demande: null })
  demande.resolve(ok)
}
