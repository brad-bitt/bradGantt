'use client'
import { useEffect, useState } from 'react'
import { create } from 'zustand'

/** Les deux façons de voir un projet : la frise (le Gantt) et la liste (« qu'est-ce que je fais ? »). */
export type Vue = 'frise' | 'liste'

export const CLE_VUE = 'bradgantt:vue'
/** Au-dessous, la liste est la vue par défaut : une frise en portrait se lit mal. */
const TELEPHONE = '(max-width: 639px)'

function lireChoix(): Vue | null {
  try {
    const v = localStorage.getItem(CLE_VUE)
    return v === 'frise' || v === 'liste' ? v : null
  } catch {
    return null
  }
}

interface VueState {
  /** Le choix fait sur cet appareil, ou `null` : la vue suit alors la taille de l'écran. */
  choix: Vue | null
  lu: boolean
  lire: () => void
  choisir: (v: Vue) => void
}

export const useVueStore = create<VueState>((set) => ({
  choix: null,
  lu: false,
  lire: () => set({ choix: lireChoix(), lu: true }),
  choisir: (choix) => {
    try { localStorage.setItem(CLE_VUE, choix) } catch {}
    set({ choix })
  },
}))

/** La vue à montrer : le choix de l'appareil, sinon la liste sur téléphone et la frise ailleurs. */
export function useVue(): Vue {
  const choix = useVueStore((s) => s.choix)
  const lu = useVueStore((s) => s.lu)
  const lire = useVueStore((s) => s.lire)
  const [telephone, setTelephone] = useState(false)
  useEffect(() => {
    if (!lu) lire()
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(TELEPHONE)
    const maj = () => setTelephone(mq.matches)
    maj()
    mq.addEventListener('change', maj)
    return () => mq.removeEventListener('change', maj)
  }, [lu, lire])
  return choix ?? (telephone ? 'liste' : 'frise')
}

/** Vrai sur un écran de téléphone (moins de 640 px de large), suivi au redimensionnement. */
export function useTelephone(): boolean {
  const [tel, setTel] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(TELEPHONE)
    const suivre = () => setTel(mq.matches)
    suivre()
    mq.addEventListener('change', suivre)
    return () => mq.removeEventListener('change', suivre)
  }, [])
  return tel
}
