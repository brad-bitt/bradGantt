'use client'
import { useState } from 'react'
import { useGanttStore, selectCanEdit } from '@/lib/gantt/store'
import type { TaskType } from '@/lib/gantt/types'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Menu } from '@/components/ui/Menu'
import { ZoomControls } from './ZoomControls'
import { ChoixVue } from './ChoixVue'
import { useVue } from '@/lib/gantt/vue'
import { compteARebours, phraseJourJ } from '@/lib/gantt/jour-j'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { parseDate } from '@/lib/gantt/dates'
import { MenuAide } from '@/components/guide/AideProjet'
import { MenuExporter } from './MenuExporter'
import { ImporterCorrections } from './ImporterCorrections'

/**
 * Barre d'outils de VUE. Nom du projet, rôle, membres et lien Tickets sont dans l'en-tête ; ne
 * restent ici que les commandes qui agissent sur le diagramme : regarder (zoom, aujourd'hui) à
 * gauche, créer à droite.
 */
export function GanttToolbar() {
  const canEdit = useGanttStore(selectCanEdit)
  const openEditor = useGanttStore((s) => s.openEditor)
  const today = useGanttStore((s) => s.today)
  const scrollToDate = useGanttStore((s) => s.scrollToDate)
  const frise = useVue() === 'frise'
  const jourJ = useGanttStore((s) => s.jourJ)
  const rebours = compteARebours(jourJ, today)
  const [importOuvert, setImportOuvert] = useState(false)
  /**
   * Un groupe, ou une tâche d'un groupe, est sélectionné : la tâche ou le jalon neufs y entrent
   * d'emblée (on vient de toucher la logistique, on ajoute à la logistique). Le réglage reste
   * visible et modifiable dans la fenêtre, sous « Plus de réglages », ouvert d'office.
   */
  const create = (type: TaskType) => {
    const s = useGanttStore.getState()
    const choisie = s.selection?.kind === 'task' ? s.tasks[s.selection.id] : undefined
    const groupe = type === 'group' || !choisie ? null : choisie.type === 'group' ? choisie.id : choisie.parentId
    openEditor({ mode: 'create', parentId: groupe && s.tasks[groupe]?.type === 'group' ? groupe : null, type })
  }

  // `flex-wrap` : sur un très petit téléphone (320 px), ou avec le compte à rebours du jour J, la
  // barre passe sur deux rangées plutôt que d'écraser « Frise / Liste ».
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line bg-surface px-3 py-2 sm:flex-nowrap sm:gap-3 sm:px-6 short:gap-2 short:py-1">
      <ChoixVue />
      {frise && <ZoomControls />}
      {/* Sur téléphone, la barre ne garde que J / S / M et « + » : « Aujourd'hui » n'y tient pas.
          `max-sm:hidden` et non `hidden sm:inline-flex` : le `inline-flex` de base du Button est
          émis après `hidden` et l'emporterait, le bouton resterait visible. */}
      {frise && (
        <Button size="sm" variant="secondary" className="max-sm:hidden" onClick={() => scrollToDate(today)}>
          Aujourd&apos;hui
        </Button>
      )}
      {rebours && jourJ && (
        // Le compte à rebours, toujours sous les yeux ; le toucher amène la frise au jour J.
        <button
          type="button"
          data-testid="jour-j"
          onClick={() => scrollToDate(jourJ)}
          title={`Jour J le ${format(parseDate(jourJ), 'EEEE d MMMM yyyy', { locale: fr })}, ${phraseJourJ(jourJ, today)}`}
          className="shrink-0 rounded-full bg-emerald/25 px-2 py-0.5 font-mono text-sm font-medium text-ink focus-ring hover:bg-emerald/40"
        >
          {rebours}
        </button>
      )}
      <MenuAide />
      <MenuExporter onImporter={canEdit ? () => setImportOuvert(true) : undefined} />
      {/* Importer une correction a son propre bouton, à côté d'« Exporter » et teinté : c'est le
          retour de l'avis, le geste qu'on cherche une fois la correction reçue. */}
      {canEdit && (
        <button
          type="button"
          data-testid="bouton-importer"
          onClick={() => setImportOuvert(true)}
          title="Importer une correction"
          className="zone-tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control border border-emerald/60 bg-emerald/20 px-2 text-sm font-medium text-ink focus-ring hover:bg-emerald/35 etroit:w-8 etroit:justify-center etroit:px-0"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v12M7 10l5 5 5-5M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
          </svg>
          <span className="etroit:sr-only">Importer une correction</span>
        </button>
      )}
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        {canEdit ? (
          <>
            {/* Ordre de lecture : les secondaires d'abord, le principal au bout de la barre,
                là où l'œil finit sa course. */}
            <span className="flex items-center gap-3 etroit:hidden">
              <Button size="sm" variant="secondary" onClick={() => create('milestone')}>+ Jalon</Button>
              <Button size="sm" variant="secondary" onClick={() => create('group')}>+ Groupe</Button>
              <Button size="sm" onClick={() => create('task')}>+ Tâche</Button>
            </span>
            {/* Sur téléphone, trois boutons ne tiennent pas à côté du zoom : un seul « + »
                principal, qui ouvre le choix. */}
            <Menu
              label="Ajouter"
              className="hidden etroit:inline-flex"
              trigger={<span aria-hidden className="text-lg leading-none">+</span>}
              triggerClassName="size-8 rounded-control bg-ink text-paper font-medium hover:bg-ink/88"
              entries={[
                { id: 'task', label: 'Tâche', onSelect: () => create('task') },
                { id: 'milestone', label: 'Jalon', onSelect: () => create('milestone') },
                { id: 'group', label: 'Groupe', onSelect: () => create('group') },
              ]}
            />
          </>
        ) : (
          <Badge color="cyan">Lecture seule</Badge>
        )}
      </div>
      {canEdit && <ImporterCorrections open={importOuvert} onClose={() => setImportOuvert(false)} />}
    </div>
  )
}
