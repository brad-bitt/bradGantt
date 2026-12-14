'use client'
import { useEffect } from 'react'
import { captureInstallPrompt } from '@/lib/push/install'

/**
 * Enregistre le service worker (notifications push) et suit ses demandes de navigation : le
 * toucher d'une notification ouvre la page qu'elle annonce, même si l'appli était déjà ouverte.
 * Ne rend rien.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => captureInstallPrompt(), [])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null
      if (data?.type !== 'bradgantt:open' || !data.url) return
      const target = new URL(data.url, window.location.origin)
      if (target.origin !== window.location.origin) return
      window.location.assign(target.pathname + target.search + target.hash)
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])
  return null
}
