'use client'
import { useState } from 'react'
import { Menu, type MenuEntry } from '@/components/ui/Menu'
import { selectCanEdit, useGanttStore } from '@/lib/gantt/store'
import { ImporterCorrections } from './ImporterCorrections'
import { calendrierIcs } from '@/lib/gantt/ics'
import { resumePourAvis } from '@/lib/gantt/resumeAvis'
import { dessinerFrise } from '@/lib/export/frise'
import { blobVersDataUrl, svgVersPng } from '@/lib/export/image'
import { csvDuProjet } from '@/lib/export/tableur'
import { useToastStore } from '@/lib/toast/store'
import { avecAttente } from '@/lib/ui/attente'

/** L'instant présent au format iCalendar UTC : 20261214T093000Z. */
const maintenantIcs = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/**
 * Un nom de fichier sans ce que les systèmes refusent, ni accents : Chromium remplace par
 * « download » un nom accentué donné à un lien de téléchargement. Le titre DANS le fichier,
 * lui, garde ses accents.
 */
export const nomDeFichier = (nom: string) =>
  nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]+/g, ' ').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'projet'

/** Un écran tactile : là, la feuille de partage (AirDrop, Mail, Drive…) vaut mieux qu'un téléchargement. */
const tactile = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

/**
 * « Exporter », en trois rubriques :
 * - pour une présentation : un PowerPoint prêt à projeter (Keynote et Google Slides l'ouvrent
 *   aussi), l'image de la frise à coller dans une diapositive, ou le PDF ;
 * - pour d'autres outils : un tableur (CSV à la française) et l'agenda (.ics) ;
 * - pour un avis : le projet en texte, à coller dans une conversation.
 */
export function MenuExporter() {
  const projectId = useGanttStore((s) => s.projectId)
  const projectName = useGanttStore((s) => s.projectName)
  const tasks = useGanttStore((s) => s.tasks)
  const dependencies = useGanttStore((s) => s.dependencies)
  const members = useGanttStore((s) => s.members)
  const today = useGanttStore((s) => s.today)
  const jourJ = useGanttStore((s) => s.jourJ)
  const canEdit = useGanttStore(selectCanEdit)
  const toast = useToastStore((s) => s.push)
  const [importOuvert, setImportOuvert] = useState(false)

  const donnees = () => ({ tasks: Object.values(tasks), dependencies: Object.values(dependencies) })

  const telecharger = (blob: Blob, extension: string) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${nomDeFichier(projectName)}.${extension}`
    document.body.append(a)
    a.click()
    a.remove()
    // Libérée trop tôt, Safari télécharge un fichier vide.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  /** Un fichier à garder ou à envoyer : la feuille de partage sur téléphone, le téléchargement ailleurs. */
  const livrer = async (blob: Blob, extension: string) => {
    const fichier = new File([blob], `${nomDeFichier(projectName)}.${extension}`, { type: blob.type })
    if (tactile() && navigator.canShare?.({ files: [fichier] })) {
      try {
        await navigator.share({ files: [fichier], title: projectName })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return // partage annulé : rien à dire
      }
    }
    telecharger(blob, extension)
  }

  const frise = () => dessinerFrise({ nom: projectName, ...donnees(), today, jourJ })
  const png = () => { const f = frise(); return svgVersPng(f.svg, f.largeur, f.hauteur) }

  const presentation = () => avecAttente('Préparation de la présentation…', async () => {
    try {
      const { contenuPresentation, fichierPresentation } = await import('@/lib/export/presentation')
      // La diapositive porte déjà le titre : l'image garde sa légende, pas son en-tête.
      const f = dessinerFrise({ nom: projectName, ...donnees(), today, jourJ, titre: false })
      const image = { dataUrl: await blobVersDataUrl(await svgVersPng(f.svg, f.largeur, f.hauteur)), largeur: f.largeur, hauteur: f.hauteur }
      const contenu = contenuPresentation({ nom: projectName, ...donnees(), members, today, jourJ })
      await livrer(await fichierPresentation(contenu, image), 'pptx')
    } catch {
      toast('error', 'La présentation n’a pas pu être préparée. Réessaie.')
    }
  })

  // L'image part au presse-papiers DANS le geste (exigence de Safari) : on lui passe la promesse.
  const copierImage = () => avecAttente('Préparation de l’image…', async () => {
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('pas de copie d’image')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })])
      toast('success', 'Image copiée : colle-la dans ta diapositive.')
    } catch {
      try {
        await livrer(await png(), 'png')
        toast('success', 'Copie impossible ici : l’image est téléchargée à la place.')
      } catch {
        toast('error', 'L’image n’a pas pu être préparée.')
      }
    }
  })

  const imagePng = () => avecAttente('Préparation de l’image…', async () => {
    try { await livrer(await png(), 'png') } catch { toast('error', 'L’image n’a pas pu être préparée.') }
  })

  const tableur = () =>
    void livrer(new Blob([csvDuProjet({ ...donnees(), members, today })], { type: 'text/csv;charset=utf-8' }), 'csv')

  const agenda = () =>
    telecharger(
      new Blob([calendrierIcs({ projectId, projectName, tasks: Object.values(tasks), jourJ, stamp: maintenantIcs() })], { type: 'text/calendar;charset=utf-8' }),
      'ics',
    )

  const texte = () => resumePourAvis({ projectName, ...donnees(), members, today, jourJ })

  // Copier, pour coller dans une conversation : le geste le plus court sur un téléphone. Si le
  // presse-papiers est refusé, le fichier part à la place — on ne repart jamais les mains vides.
  const copierTexte = async () => {
    const contenu = texte()
    try {
      await navigator.clipboard.writeText(contenu)
      toast('success', 'Copié : colle-le dans ta conversation pour avoir un avis.')
    } catch {
      telecharger(new Blob([contenu], { type: 'text/markdown;charset=utf-8' }), 'md')
      toast('success', 'Copie refusée : le texte est téléchargé à la place.')
    }
  }

  const entries: MenuEntry[] = [
    { kind: 'heading', id: 'h-pres', label: 'Pour une présentation' },
    { id: 'pptx', label: 'PowerPoint, Keynote, Slides (.pptx)', onSelect: () => void presentation() },
    { id: 'copier-image', label: 'Copier l’image de la frise', onSelect: () => void copierImage() },
    { id: 'png', label: 'Image de la frise (.png)', onSelect: () => void imagePng() },
    { id: 'pdf', label: 'Imprimer ou PDF', onSelect: () => window.location.assign(`/imprimer/${projectId}?auto=1`) },
    { kind: 'heading', id: 'h-outils', label: 'Vers d’autres outils' },
    { id: 'csv', label: 'Tableur Excel ou Sheets (.csv)', onSelect: tableur },
    { id: 'ics', label: 'Ajouter à mon agenda (.ics)', onSelect: agenda },
    { kind: 'heading', id: 'h-avis', label: canEdit ? 'Avis et corrections' : 'Pour un avis' },
    { id: 'avis', label: 'Copier pour un avis (texte)', onSelect: () => void copierTexte() },
    { id: 'md', label: 'Télécharger en texte (.md)', onSelect: () => telecharger(new Blob([texte()], { type: 'text/markdown;charset=utf-8' }), 'md') },
    ...(canEdit ? [{ id: 'importer', label: 'Importer des corrections…', onSelect: () => setImportOuvert(true) }] : []),
  ]

  return (
    <>
      <Menu
        label="Exporter"
        align="start"
        trigger={
          <>
            <span className="text-sm font-medium max-sm:hidden">Exporter</span>
            {/* Sur téléphone, la place manque : l'icône de partage, à côté du « ? ». */}
            <svg aria-hidden viewBox="0 0 24 24" className="size-4 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
            </svg>
          </>
        }
        triggerClassName="h-8 rounded-control px-2 text-ink-soft hover:bg-ink/6 hover:text-ink max-sm:flex max-sm:w-8 max-sm:items-center max-sm:justify-center max-sm:border max-sm:border-line max-sm:px-0 max-sm:text-ink"
        entries={entries}
      />
      {canEdit && <ImporterCorrections open={importOuvert} onClose={() => setImportOuvert(false)} />}
    </>
  )
}
