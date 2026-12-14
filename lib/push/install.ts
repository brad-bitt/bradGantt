'use client'

/** L'invite d'installation d'Android (Chrome, Edge, Samsung Internet). */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

/**
 * Le navigateur ne propose l'installation qu'une fois, très tôt : on garde l'événement pour le
 * rejouer au geste, depuis la fenêtre « Notifications et appli ». Appelée au montage de la page.
 */
export function captureInstallPrompt(): () => void {
  const onPrompt = (e: Event) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    listeners.forEach((l) => l())
  }
  const onInstalled = () => {
    deferred = null
    listeners.forEach((l) => l())
  }
  window.addEventListener('beforeinstallprompt', onPrompt)
  window.addEventListener('appinstalled', onInstalled)
  return () => {
    window.removeEventListener('beforeinstallprompt', onPrompt)
    window.removeEventListener('appinstalled', onInstalled)
  }
}

export function canPromptInstall(): boolean {
  return deferred !== null
}

export function onInstallPromptChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Ouvre l'invite d'installation. Rend vrai si la personne a accepté. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  const event = deferred
  deferred = null
  await event.prompt()
  const { outcome } = await event.userChoice
  listeners.forEach((l) => l())
  return outcome === 'accepted'
}
