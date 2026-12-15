'use client'
import { Menu } from '@/components/ui/Menu'
import { useGanttStore } from '@/lib/gantt/store'
import { calendrierIcs } from '@/lib/gantt/ics'
import { resumePourAvis } from '@/lib/gantt/resumeAvis'
import { useToastStore } from '@/lib/toast/store'

/** L'instant présent au format iCalendar UTC : 20261214T093000Z. */
const maintenantIcs = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Un nom de fichier sans ce que les systèmes refusent. */
const nomDeFichier = (nom: string) => nom.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'projet'

/**
 * « Exporter » : le projet sur papier ou en PDF (une page à part, la frise entière), ou dans
 * l'agenda du téléphone (un fichier .ics, une journée par tâche, le jour J compris), ou en texte
 * pour demander un avis (`resumePourAvis`, du Markdown à coller dans une conversation).
 */
export function MenuExporter() {
  const projectId = useGanttStore((s) => s.projectId)
  const projectName = useGanttStore((s) => s.projectName)
  const tasks = useGanttStore((s) => s.tasks)
  const jourJ = useGanttStore((s) => s.jourJ)

  const dependencies = useGanttStore((s) => s.dependencies)
  const members = useGanttStore((s) => s.members)
  const today = useGanttStore((s) => s.today)
  const toast = useToastStore((s) => s.push)

  const telecharger = (contenu: string, type: string, extension: string) => {
    const url = URL.createObjectURL(new Blob([contenu], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${nomDeFichier(projectName)}.${extension}`
    document.body.append(a)
    a.click()
    a.remove()
    // Libérée trop tôt, Safari télécharge un fichier vide.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const agenda = () =>
    telecharger(
      calendrierIcs({ projectId, projectName, tasks: Object.values(tasks), jourJ, stamp: maintenantIcs() }),
      'text/calendar;charset=utf-8',
      'ics',
    )

  const texte = () =>
    resumePourAvis({ projectName, tasks: Object.values(tasks), dependencies: Object.values(dependencies), members, today, jourJ })

  // Copier, pour coller dans une conversation : le geste le plus court sur un téléphone. Si le
  // presse-papiers est refusé, le fichier part à la place — on ne repart jamais les mains vides.
  const copier = async () => {
    const contenu = texte()
    try {
      await navigator.clipboard.writeText(contenu)
      toast('success', 'Copié : colle-le dans ta conversation pour avoir un avis.')
    } catch {
      telecharger(contenu, 'text/markdown;charset=utf-8', 'md')
      toast('success', 'Copie refusée : le texte est téléchargé à la place.')
    }
  }

  return (
    <Menu
      label="Exporter"
      align="start"
      trigger={<span className="text-sm font-medium">Exporter</span>}
      triggerClassName="h-8 rounded-control px-2 text-ink-soft hover:bg-ink/6 hover:text-ink"
      entries={[
        { id: 'pdf', label: 'Imprimer ou PDF', onSelect: () => window.location.assign(`/imprimer/${projectId}?auto=1`) },
        { id: 'ics', label: 'Ajouter à mon agenda (.ics)', onSelect: agenda },
        { id: 'avis', label: 'Copier pour un avis (texte)', onSelect: () => void copier() },
        { id: 'md', label: 'Télécharger en texte (.md)', onSelect: () => telecharger(texte(), 'text/markdown;charset=utf-8', 'md') },
      ]}
    />
  )
}
