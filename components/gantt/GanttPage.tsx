'use client'
import { useEffect } from 'react'
import { useGanttStore, type HydratePayload } from '@/lib/gantt/store'
import { GanttToolbar } from './GanttToolbar'
import { GanttView } from './GanttView'
import { GanttSummary } from './GanttSummary'
import { ListeTaches } from './ListeTaches'
import { useVue, useTelephone } from '@/lib/gantt/vue'
import { EmptyProject } from './EmptyProject'
import { useTempsReel } from '@/lib/gantt/temps-reel'
import { ContextMenu } from './ContextMenu'
import { TaskEditor } from './TaskEditor'
import { Astuces, FenetresAide } from '@/components/guide/AideProjet'
import { Chargement } from '@/components/layout/Chargement'

export function GanttPage({ payload }: { payload: HydratePayload }) {
  const hydrate = useGanttStore((s) => s.hydrate)
  // Le store est un singleton de module : au premier rendu il contient encore les données du
  // projet précédent (ou l'état vide initial). On attend que `hydrate` ait tourné avant de
  // monter la vue, sinon on afficherait brièvement le Gantt d'un autre projet.
  const ready = useGanttStore((s) => s.projectId === payload.projectId)
  const vue = useVue()
  const vide = useGanttStore((s) => Object.keys(s.tasks).length === 0)
  const telephone = useTelephone()

  useEffect(() => { hydrate(payload) }, [hydrate, payload])
  useTempsReel(ready ? payload.projectId : '')

  if (!ready) return <Chargement message="Ouverture du diagramme…" patience={null} />
  return (
    // La hauteur vient du layout de projet (colonne pleine fenêtre sous l'en-tête) : une
    // soustraction en dur se trompait dès que l'en-tête passait sur deux rangées.
    <div className="flex min-h-0 flex-1 flex-col">
      <GanttToolbar />
      {/* Un projet vide : au bureau, la carte d'accueil se pose sur la frise ; sur téléphone, elle
          prend tout l'écran — posée sur la frise, la colonne des tâches la recouvrait. */}
      {vide && telephone ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3"><EmptyProject autonome /></div>
      ) : vue === 'liste' && !vide ? <ListeTaches /> : <GanttView />}
      <GanttSummary />
      <TaskEditor />
      <ContextMenu />
      <FenetresAide />
      <Astuces />
    </div>
  )
}
