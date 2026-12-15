'use client'
import { useEffect, useRef, useState } from 'react'
import {
  INTERVALLE_VERIFICATION_MS, VERSION_ICI, estNouvelle, lireVersionEnLigne, saisieEnCours,
} from '@/lib/pwa/version'

/**
 * « Une nouvelle version est là » : un bandeau en bas de l'écran après une mise en prod.
 * « Mettre à jour » recharge tout de suite ; « Plus tard » le range, et la version s'applique
 * quand on quitte l'appli (jamais au milieu d'une saisie). On vérifie à chaque retour dans
 * l'appli et toutes les 30 minutes au premier plan.
 */
export function MiseAJour() {
  const [disponible, setDisponible] = useState<string | null>(null)
  /** La version mise de côté par « Plus tard » : une version encore plus neuve se repropose. */
  const [rangee, setRangee] = useState<string | null>(null)
  const attente = useRef<string | null>(null)

  useEffect(() => {
    let annule = false
    const verifier = async () => {
      const enLigne = await lireVersionEnLigne()
      if (annule || !estNouvelle(VERSION_ICI, enLigne)) return
      attente.current = enLigne
      setDisponible(enLigne)
    }
    const surVisibilite = () => {
      if (document.visibilityState === 'visible') { void verifier(); return }
      // On quitte l'appli : c'est le bon moment pour appliquer la version qui attend.
      if (attente.current && !saisieEnCours()) window.location.reload()
    }
    void verifier()
    const minuteur = window.setInterval(() => {
      if (document.visibilityState === 'visible') void verifier()
    }, INTERVALLE_VERIFICATION_MS)
    document.addEventListener('visibilitychange', surVisibilite)
    return () => {
      annule = true
      window.clearInterval(minuteur)
      document.removeEventListener('visibilitychange', surVisibilite)
    }
  }, [])

  if (!disponible || rangee === disponible) return null
  return (
    <div
      role="status"
      className="anim-toast fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-card bg-ink px-4 py-3 text-paper shadow-float sm:left-4 sm:right-auto sm:mx-0"
    >
      <p className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">Nouvelle version disponible</span>
        <span className="block text-paper/80">Les dernières nouveautés t’attendent.</span>
      </p>
      <button
        type="button"
        onClick={() => setRangee(disponible)}
        className="h-9 shrink-0 rounded-control px-2 text-sm text-paper/85 hover:text-paper focus-ring"
      >
        Plus tard
      </button>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="h-9 shrink-0 rounded-control bg-paper px-3 text-sm font-medium text-ink hover:bg-paper/90 focus-ring"
      >
        Mettre à jour
      </button>
    </div>
  )
}
