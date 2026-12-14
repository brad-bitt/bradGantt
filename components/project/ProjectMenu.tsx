'use client'
import { useState, useTransition } from 'react'
import { Menu, type MenuEntry } from '@/components/ui/Menu'
import { RenameProjectDialog } from './RenameProjectDialog'
import { JourJDialog } from './JourJDialog'
import { DuplicateProjectDialog } from './DuplicateProjectDialog'
import { deleteProject, setTicketsEnabled } from '@/app/(app)/(accueil)/projects/actions'
import { toast } from '@/lib/toast/store'
import { confirmer } from '@/lib/confirm/store'
import { effacer, retablir } from '@/lib/anim/mouvement'

export interface ProjectMenuProps {
  projectId: string
  projectName: string
  ticketsEnabled: boolean
  /** Le jour J du projet, s'il en a un. */
  jourJ?: string | null
  /** Vrai dans l'en-tête : la page courante appartient au projet supprimé, il faut en sortir. */
  leaveOnDelete?: boolean
  triggerClassName?: string
}

/**
 * Les commandes rares d'un projet, réservées au propriétaire : renommer, basculer les tickets,
 * supprimer. Le MÊME menu sur la carte et dans l'en-tête — deux listes finiraient par diverger.
 *
 * Le libellé de bascule dit l'action (« Activer » / « Désactiver ») : dans un menu, il n'y a pas
 * d'état enfoncé à lire comme sur l'ancien bouton « Tickets ».
 */
export function ProjectMenu({ projectId, projectName, ticketsEnabled, jourJ = null, leaveOnDelete = false, triggerClassName }: ProjectMenuProps) {
  const [renaming, setRenaming] = useState(false)
  const [dialog, setDialog] = useState<'jour-j' | 'dupliquer' | null>(null)
  const [, start] = useTransition()

  function toggleTickets() {
    start(async () => {
      const res = await setTicketsEnabled(projectId, !ticketsEnabled)
      if (res.error) toast.error(res.error)
    })
  }

  async function remove() {
    if (!(await confirmer(`Supprimer « ${projectName} » et toutes ses tâches ?`))) return
    // Dans la liste, la carte s'efface pendant que le serveur supprime ; un refus la rend.
    const carte = leaveOnDelete ? null : document.querySelector(`[data-project-card="${projectId}"]`)
    const effacement = effacer(carte)
    start(async () => {
      // Avec `leaveOnDelete`, l'action redirige : la promesse ne revient pas avec un résultat.
      const res = await deleteProject(projectId, leaveOnDelete)
      await effacement
      if (res?.error) {
        retablir(carte)
        toast.error(res.error)
      }
    })
  }

  const entries: MenuEntry[] = [
    { id: 'rename', label: 'Renommer', onSelect: () => setRenaming(true) },
    { id: 'jour-j', label: jourJ ? 'Changer le jour J' : 'Poser un jour J', onSelect: () => setDialog('jour-j') },
    { id: 'duplicate', label: 'Dupliquer', onSelect: () => setDialog('dupliquer') },
    { id: 'tickets', label: ticketsEnabled ? 'Désactiver les tickets' : 'Activer les tickets', onSelect: toggleTickets },
    { id: 'delete', label: 'Supprimer', danger: true, onSelect: remove },
  ]

  return (
    <>
      <Menu label="Actions du projet" entries={entries} triggerClassName={triggerClassName} />
      {dialog === 'jour-j' && <JourJDialog projectId={projectId} current={jourJ} open onClose={() => setDialog(null)} />}
      {dialog === 'dupliquer' && <DuplicateProjectDialog projectId={projectId} projectName={projectName} open onClose={() => setDialog(null)} />}
      {renaming && <RenameProjectDialog projectId={projectId} currentName={projectName} open onClose={() => setRenaming(false)} />}
    </>
  )
}
