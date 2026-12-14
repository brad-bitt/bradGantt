'use client'
import { useCallback, useEffect, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { currentSubscription, disablePush, enablePush, isIos, isStandalone, pushSupport, type PushSupport } from '@/lib/push/client'
import { canPromptInstall, onInstallPromptChange, promptInstall } from '@/lib/push/install'

type State =
  | { kind: 'loading' }
  | { kind: 'ios-install' }
  | { kind: 'unsupported' }
  | { kind: 'denied' }
  | { kind: 'off' }
  | { kind: 'on' }

async function readState(support: PushSupport): Promise<State> {
  if (support === 'ios-install') return { kind: 'ios-install' }
  if (support === 'unsupported') return { kind: 'unsupported' }
  if (Notification.permission === 'denied') return { kind: 'denied' }
  return (await currentSubscription()) ? { kind: 'on' } : { kind: 'off' }
}

/**
 * « Notifications et appli », ouverte depuis le menu du compte : installer BradGantt sur l'écran
 * d'accueil, puis activer les notifications de cet appareil. La permission n'est demandée qu'au
 * clic sur « Activer », jamais à l'ouverture d'un écran.
 */
export function NotificationsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [installable, setInstallable] = useState(false)
  const [standalone, setStandalone] = useState(true)

  const refresh = useCallback(async () => {
    setState(await readState(pushSupport()))
  }, [])

  useEffect(() => {
    if (!open) return
    setMessage(null)
    setStandalone(isStandalone())
    setInstallable(canPromptInstall())
    void refresh()
    return onInstallPromptChange(() => setInstallable(canPromptInstall()))
  }, [open, refresh])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setMessage(null)
    try {
      await action()
    } catch (e) {
      setMessage(`Échec : ${(e as Error).message}`)
    } finally {
      setBusy(false)
      await refresh()
    }
  }

  const enable = () =>
    run(async () => {
      const permission = await enablePush()
      if (permission === 'granted') await sendTest()
    })

  const sendTest = async () => {
    const res = await fetch('/api/push/test', { method: 'POST' })
    const body = (await res.json().catch(() => ({}))) as { configured?: boolean; sent?: number }
    if (body.configured === false) setMessage("Cet appareil est abonné, mais le serveur n'a pas encore sa clé d'envoi : rien ne partira tant qu'elle manque.")
    else if (body.sent) setMessage('Une notification d’essai vient de partir.')
    else setMessage("La notification d'essai n'est pas partie. Désactive puis réactive les notifications.")
  }

  const ios = typeof navigator !== 'undefined' && isIos()

  return (
    <Dialog open={open} onClose={onClose} title="Notifications et appli">
      <div className="space-y-5 text-base">
        {!standalone && (
          <section className="space-y-2">
            <h3 className="font-display text-lg">Installer BradGantt</h3>
            {ios ? (
              <ol className="list-decimal space-y-1 pl-5 text-ink-soft">
                <li>Ouvre ce site dans <strong className="text-ink">Safari</strong>.</li>
                <li>Touche <strong className="text-ink">Partager</strong> (le carré avec une flèche vers le haut).</li>
                <li>Choisis <strong className="text-ink">« Sur l’écran d’accueil »</strong>, puis <strong className="text-ink">Ajouter</strong>.</li>
                <li>Ouvre BradGantt depuis sa nouvelle icône, et reviens ici pour les notifications.</li>
              </ol>
            ) : installable ? (
              <>
                <p className="text-ink-soft">Une icône sur l’écran d’accueil, plein écran, sans barre d’adresse.</p>
                <Button variant="secondary" disabled={busy} onClick={() => void promptInstall()}>
                  Installer l’application
                </Button>
              </>
            ) : (
              <p className="text-ink-soft">
                Dans le menu du navigateur (⋮), choisis <strong className="text-ink">« Installer l’application »</strong> ou{' '}
                <strong className="text-ink">« Ajouter à l’écran d’accueil »</strong>.
              </p>
            )}
          </section>
        )}

        <section className="space-y-2">
          <h3 className="font-display text-lg">Notifications</h3>
          <p className="text-ink-soft">
            Être prévenu quand on te confie une tâche ou un ticket, ou quand quelqu’un rejoint ton projet.
          </p>
          {state.kind === 'loading' && <p className="text-ink-soft">…</p>}
          {state.kind === 'ios-install' && (
            <p>Sur iPhone et iPad, les notifications n’existent que dans l’appli installée (iOS 16.4 ou plus récent) : installe-la d’abord.</p>
          )}
          {state.kind === 'unsupported' && <p>Ce navigateur ne sait pas recevoir de notifications.</p>}
          {state.kind === 'denied' && (
            <p>
              Les notifications sont bloquées pour BradGantt.{' '}
              {ios ? 'Rouvre-les dans Réglages › Notifications › BradGantt.' : 'Rouvre-les dans les réglages du site (le cadenas de la barre d’adresse) ou de l’appli installée.'}
            </p>
          )}
          {state.kind === 'off' && (
            <Button disabled={busy} onClick={() => void enable()}>
              Activer les notifications
            </Button>
          )}
          {state.kind === 'on' && (
            <div className="space-y-3">
              <p>
                <strong>Activées sur cet appareil.</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={busy} onClick={() => void run(sendTest)}>
                  Envoyer un essai
                </Button>
                <Button variant="quiet" disabled={busy} onClick={() => void run(disablePush)}>
                  Désactiver
                </Button>
              </div>
            </div>
          )}
          {message && (
            <p role="status" className="text-ink-soft">
              {message}
            </p>
          )}
        </section>
      </div>
    </Dialog>
  )
}
