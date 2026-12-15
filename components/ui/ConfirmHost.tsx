'use client'
import { Dialog } from './Dialog'
import { Button } from './Button'
import { repondre, useConfirmStore } from '@/lib/confirm/store'

/** La fenêtre de `confirmer()`. Montée une fois, dans le layout racine. */
export function ConfirmHost() {
  const demande = useConfirmStore((s) => s.demande)
  if (!demande) return null
  return (
    <Dialog
      open
      onClose={() => repondre(false)}
      title={demande.message}
      footer={
        <>
          <Button variant="secondary" onClick={() => repondre(false)}>{demande.annulerLabel}</Button>
          <Button variant={demande.ton === 'danger' ? 'danger' : 'primary'} onClick={() => repondre(true)}>{demande.confirmLabel}</Button>
        </>
      }
    >
      {demande.detail && <p className="text-sm text-ink-soft">{demande.detail}</p>}
    </Dialog>
  )
}
