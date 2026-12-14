'use client'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { setJourJ } from '@/app/(app)/(accueil)/projects/actions'
import { toast } from '@/lib/toast/store'
import { useGanttStore } from '@/lib/gantt/store'

/** Poser, changer ou retirer le jour J d'un projet. */
export function JourJDialog({ projectId, current, open, onClose }: { projectId: string; current: string | null; open: boolean; onClose: () => void }) {
  const [date, setDate] = useState(current ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function save(value: string | null) {
    start(async () => {
      setError(null)
      const res = await setJourJ(projectId, value)
      if (res.fieldError) { setError(res.fieldError); return }
      if (res.error) { toast.error(res.error); return }
      // La frise ouverte suit tout de suite, sans attendre la relecture du serveur.
      if (useGanttStore.getState().projectId === projectId) useGanttStore.getState().setJourJ(value)
      toast.success(value ? 'Jour J enregistré' : 'Jour J retiré')
      onClose()
    })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Le jour J"
      footer={
        <>
          {current && <Button variant="danger-quiet" className="mr-auto" disabled={pending} onClick={() => save(null)}>Retirer</Button>}
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="jour-j" disabled={pending}>Enregistrer</Button>
        </>
      }
    >
      <form id="jour-j" className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); save(date || null) }}>
        <p className="text-sm text-ink-soft">
          La date qui ne bouge pas : le mariage, le déménagement, le lancement. La frise la marque
          d’un trait vert et compte à rebours ; chaque membre est prévenu une semaine avant, puis la veille.
        </p>
        <Input label="Date du jour J" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={error ?? undefined} autoFocus />
      </form>
    </Dialog>
  )
}
