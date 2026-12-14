'use client'
import { useState } from 'react'
import { useGanttStore, selectCanEdit } from '@/lib/gantt/store'
import { EXEMPLE, TEMPLATES, TEMPLATES_PERSO, instantiate, instantiateBackward, type ProjectTemplate } from '@/lib/gantt/templates'
import { useGuideStore } from '@/lib/guide/store'
import { Input } from '@/components/ui/Input'
import { setJourJ as enregistrerJourJ } from '@/app/(app)/(accueil)/projects/actions'
import { applyTemplate } from '@/lib/gantt/apply-template'
import { Button } from '@/components/ui/Button'
import { MiniGantt } from '@/components/project/MiniGantt'
import { useGanttViewOptionnel } from './GanttView'

/**
 * Écran d'accueil d'un projet sans aucune tâche.
 *
 * Il remplace une boîte de deux mots posée sur une grille nue : c'était le premier écran d'un
 * projet neuf, et il ne disait ni quoi faire ni par où commencer.
 *
 * Les trois boutons NE REPRENNENT PAS les libellés de la barre d'outils (« + Tâche »…) : deux
 * boutons de même nom coexisteraient à l'écran, indiscernables pour un lecteur d'écran comme
 * pour un test. « Première tâche » dit en plus ce que le geste a de particulier ici.
 *
 * `sticky` et non `absolute` : la carte est ancrée à la largeur de la sidebar, mesurée sur le
 * CONTENEUR défilé. Posée dans la timeline, le recentrage initial sur aujourd'hui la pousserait
 * hors du champ (mesuré à x = -639 sur un projet neuf) et on atterrirait sur une grille nue sans
 * la moindre indication ; ici, elle reste au même endroit quel que soit le défilement horizontal.
 */
export function EmptyProject({ autonome = false }: { autonome?: boolean } = {}) {
  const canEdit = useGanttStore(selectCanEdit)
  const openEditor = useGanttStore((s) => s.openEditor)
  const today = useGanttStore((s) => s.today)
  // Sur un écran étroit, la carte couvre la sidebar (vide, par définition) et prend toute la
  // largeur ; au bureau, elle se pose à droite de la colonne des tâches.
  // Seule (sur téléphone), hors de la frise : ni sidebar à éviter, ni défilement à suivre.
  const vue = useGanttViewOptionnel()
  const sidebarWidth = vue?.sidebarWidth ?? 0
  const compact = vue?.compact ?? true
  // Identifiant du modèle en cours d'application : les autres boutons se désactivent, et la
  // carte disparaît d'elle-même dès la première ligne créée.
  const [applying, setApplying] = useState<string | null>(null)
  // Rétroplanning : avec une date de jour J, les modèles se posent À REBOURS pour finir ce jour-là.
  const [jourJ, setJourJ] = useState('')
  const ouvrirAide = useGuideStore((s) => s.ouvrir)

  async function pickTemplate(id: string) {
    setApplying(id)
    const date = id === EXEMPLE.id ? undefined : jourJ || undefined
    await applyTemplate(id, date)
    // Le jour J choisi devient celui du projet (le propriétaire seul peut l'écrire) : la frise
    // le marque et compte à rebours.
    const st = useGanttStore.getState()
    if (date && st.myRole === 'owner') {
      const res = await enregistrerJourJ(st.projectId, date)
      if (!res.error && !res.fieldError) st.setJourJ(date)
    }
    setApplying(null)
  }

  return (
    <div
      data-testid="gantt-empty"
      className={autonome
        ? 'mx-auto max-w-3xl space-y-5 rounded-card border border-line bg-surface p-4 sm:p-6'
        : 'pointer-events-auto sticky w-fit max-w-3xl space-y-5 rounded-card border border-line bg-surface p-4 sm:p-6'}
      style={autonome ? undefined : compact ? { left: 12, maxWidth: 'calc(100vw - 24px)' } : { left: sidebarWidth + 16 }}
    >
      <h2 className="text-2xl">Ce projet est vide</h2>
      {canEdit ? (
        <>
          <p className="font-medium">
            Pose une première tâche, un jalon ou un groupe. Le diagramme se construit ensuite de
            proche en proche.
          </p>
          {/* Premier contact avec un Gantt : le comprendre en une minute, ou l'essayer sur un
              projet d'exemple dont chaque ligne enseigne un geste. */}
          <div className="flex flex-wrap items-center gap-3 rounded-card bg-paper p-3">
            <p className="min-w-0 basis-full text-sm sm:basis-0 sm:flex-1">Première fois avec un diagramme de Gantt ?</p>
            <Button size="sm" variant="secondary" onClick={() => ouvrirAide('guide')}>Le Gantt en 1 minute</Button>
            <Button size="sm" variant="secondary" disabled={applying !== null} onClick={() => pickTemplate(EXEMPLE.id)}>
              {applying === EXEMPLE.id ? 'Création…' : 'Découvrir avec un exemple'}
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => openEditor({ mode: 'create', parentId: null, type: 'task' })}>Première tâche</Button>
            <Button variant="secondary" onClick={() => openEditor({ mode: 'create', parentId: null, type: 'milestone' })}>Premier jalon</Button>
            <Button variant="secondary" onClick={() => openEditor({ mode: 'create', parentId: null, type: 'group' })}>Premier groupe</Button>
          </div>

          {/* Les modèles : un diagramme complet en un clic, daté d'aujourd'hui. C'est ce que
              font tous les outils du marché sur un projet vide, et c'est la façon la plus
              rapide de VOIR ce que le produit permet avant de le retailler. */}
          <div className="space-y-3 border-t border-line pt-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="font-display text-lg font-medium">Ou pars d’un modèle</p>
              <div className="w-48">
                <Input type="date" label="Jour J, facultatif" value={jourJ} onChange={(e) => setJourJ(e.target.value)} />
              </div>
            </div>
            <p className="text-sm text-ink-soft">
              {jourJ ? 'Le modèle sera posé à rebours, pour finir le jour J.' : 'Avec un jour J, le modèle se pose à rebours depuis cette date (rétroplanning).'}
            </p>
            <p className="text-sm font-medium">Pour la vie perso</p>
            <ul className="grid gap-3 sm:grid-cols-3">
              {TEMPLATES_PERSO.map((t) => (
                <TemplateChoice key={t.id} template={t} today={today} jourJ={jourJ} busy={applying !== null} applying={applying === t.id} onUse={() => pickTemplate(t.id)} />
              ))}
            </ul>
            <p className="text-sm font-medium">Pour le travail</p>
            <ul className="grid gap-3 sm:grid-cols-3">
              {TEMPLATES.map((t) => (
                <TemplateChoice key={t.id} template={t} today={today} jourJ={jourJ} busy={applying !== null} applying={applying === t.id} onUse={() => pickTemplate(t.id)} />
              ))}
            </ul>
          </div>

          <ul className="space-y-1 border-t border-line pt-3 text-sm text-ink-soft">
            <li>↳ sur une ligne enchaîne la suivante juste après elle.</li>
            <li>Glisse une barre pour la déplacer, ses bords pour l’allonger.</li>
            <li>Tire la pastille du bord droit d’une barre vers une autre pour les lier.</li>
          </ul>
        </>
      ) : (
        <p className="font-medium">Personne n’y a encore ajouté de tâche.</p>
      )}
    </div>
  )
}

function TemplateChoice({ template, today, jourJ, busy, applying, onUse }: {
  template: ProjectTemplate
  today: string
  jourJ: string
  busy: boolean
  applying: boolean
  onUse: () => void
}) {
  const planned = jourJ ? instantiateBackward(template, jourJ) : instantiate(template, today)
  const dated = planned.filter((p) => p.type !== 'group')
  const range = { start: dated.map((p) => p.startDate).sort()[0], end: dated.map((p) => p.endDate).sort().at(-1)! }
  return (
    <li className="flex flex-col gap-2 rounded-card border border-line p-3">
      <p className="font-medium leading-tight">{template.name}</p>
      {/* La vignette est celle des cartes de la liste : on reconnaît d'emblée ce qu'on obtiendra. */}
      <MiniGantt tasks={planned} range={range} today={today} />
      <p className="flex-1 text-xs text-ink-soft">{template.description}</p>
      <Button size="sm" variant="secondary" disabled={busy} onClick={onUse} aria-label={`Utiliser le modèle ${template.name}`}>
        {applying ? 'Création…' : `Utiliser · ${planned.length} lignes`}
      </Button>
    </li>
  )
}
