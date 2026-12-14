'use client'
import { useEffect } from 'react'
import { useGanttStore, type HydratePayload } from '@/lib/gantt/store'
import { GanttToolbar } from './GanttToolbar'
import { GanttView } from './GanttView'
import { GanttSummary } from './GanttSummary'
import { ListeTaches } from './ListeTaches'
import { useVue } from '@/lib/gantt/vue'
import { useTempsReel } from '@/lib/gantt/temps-reel'
import { ContextMenu } from './ContextMenu'
import { TaskEditor } from './TaskEditor'
import { Astuces, FenetresAide } from '@/components/guide/AideProjet'

export function GanttPage({ payload }: { payload: HydratePayload }) {
  const hydrate = useGanttStore((s) => s.hydrate)
  // Le store est un singleton de module : au premier rendu il contient encore les données du
  // projet précédent (ou l'état vide initial). On attend que `hydrate` ait tourné avant de
  // monter la vue, sinon on afficherait brièvement le Gantt d'un autre projet.
  const ready = useGanttStore((s) => s.projectId === payload.projectId)
  const vue = useVue()
  const vide = useGanttStore((s) => Object.keys(s.tasks).length === 0)

  useEffect(() => { hydrate(payload) }, [hydrate, payload])
  useTempsReel(ready ? payload.projectId : '')

  if (!ready) return <div className="p-8 font-mono">Chargement…</div>
  return (
    // La hauteur vient du layout de projet (colonne pleine fenêtre sous l'en-tête) : une
    // soustraction en dur se trompait dès que l'en-tête passait sur deux rangées.
    <div className="flex min-h-0 flex-1 flex-col">
      <GanttToolbar />
      {/* Un projet vide montre toujours la frise : c'est elle qui porte l'écran d'accueil. */}
      {vue === 'liste' && !vide ? <ListeTaches /> : <GanttView />}
      <GanttSummary />
      <TaskEditor />
      <ContextMenu />
      <FenetresAide />
      <Astuces />
    </div>
  )
}
