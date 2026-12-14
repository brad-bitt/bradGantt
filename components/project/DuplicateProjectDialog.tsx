'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { duplicateProject } from '@/app/(app)/(accueil)/projects/actions'
import { toast } from '@/lib/toast/store'
import { todayISO } from '@/lib/gantt/dates'

/**
 * Dupliquer un projet : le même plan, pour un autre déménagement, le prochain sprint, l'édition
 * suivante. On choisit le nom et le nouveau premier jour ; tout glisse d'autant.
 */
export function DuplicateProjectDialog({ projectId, projectName, open, onClose }: { projectId: string; projectName: string; open: boolean; onClose: () => void }) {
  const [name, setName] = useState(`${projectName} (copie)`.slice(0, 100))
  const [start, setStart] = useState(todayISO())
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      setError(null)
      const res = await duplicateProject(projectId, name, start)
      if (res.fieldError) { setError(res.fieldError); return }
      if (res.error || !res.id) { toast.error(res.error ?? 'Duplication impossible'); return }
      toast.success('Projet dupliqué')
      onClose()
      router.push(`/projects/${res.id}`)
    })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Dupliquer le projet"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" form="duplicate-project" disabled={pending}>{pending ? 'Copie…' : 'Dupliquer'}</Button>
        </>
      }
    >
      <form id="duplicate-project" onSubmit={submit} className="space-y-4 pb-2">
        <p className="text-sm text-ink-soft">Tâches, groupes, jalons et liens sont copiés. Pas les membres, ni les tickets, ni l’avancement : on repart du plan.</p>
        <Input label="Nom de la copie" value={name} onChange={(e) => setName(e.target.value)} error={error ?? undefined} maxLength={100} autoFocus />
        <Input label="Elle commence le" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </form>
    </Dialog>
  )
}
