'use client'
import { create } from 'zustand'

/** Les trois fenêtres d'aide d'un projet : le Gantt en une minute, la légende, les conseils. */
export type FenetreGuide = 'guide' | 'legende' | 'conseils' | null

export interface Astuce {
  id: string
  titre: string
  texte: string
}

/** Les astuces déjà montrées sur cet appareil : une astuce ne se dit qu'une fois. */
export const CLE_ASTUCES = 'bradgantt:astuces-vues'

export function astucesVues(): string[] {
  try {
    const brut = localStorage.getItem(CLE_ASTUCES)
    const lu = brut ? JSON.parse(brut) : []
    return Array.isArray(lu) ? lu.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function marquerVue(id: string) {
  try {
    const vues = astucesVues()
    if (!vues.includes(id)) localStorage.setItem(CLE_ASTUCES, JSON.stringify([...vues, id]))
  } catch {
    // Stockage refusé : l'astuce reviendra, ce n'est pas grave.
  }
}

interface GuideState {
  fenetre: FenetreGuide
  ouvrir: (f: Exclude<FenetreGuide, null>) => void
  fermer: () => void
  astuce: Astuce | null
  /** Montre l'astuce si elle n'a jamais été vue ici. Rend vrai si elle s'affiche. */
  montrerAstuce: (a: Astuce) => boolean
  fermerAstuce: () => void
}

export const useGuideStore = create<GuideState>((set, get) => ({
  fenetre: null,
  ouvrir: (fenetre) => set({ fenetre }),
  fermer: () => set({ fenetre: null }),
  astuce: null,
  montrerAstuce: (a) => {
    if (get().astuce || astucesVues().includes(a.id)) return false
    marquerVue(a.id)
    set({ astuce: a })
    return true
  },
  fermerAstuce: () => set({ astuce: null }),
}))
