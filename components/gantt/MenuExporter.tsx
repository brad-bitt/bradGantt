'use client'
import { Menu } from '@/components/ui/Menu'
import { useGanttStore } from '@/lib/gantt/store'
import { calendrierIcs } from '@/lib/gantt/ics'

/** L'instant présent au format iCalendar UTC : 20261214T093000Z. */
const maintenantIcs = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Un nom de fichier sans ce que les systèmes refusent. */
const nomDeFichier = (nom: string) => nom.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'projet'

/**
 * « Exporter » : le projet sur papier ou en PDF (une page à part, la frise entière), ou dans
 * l'agenda du téléphone (un fichier .ics, une journée par tâche, le jour J compris).
 */
export function MenuExporter() {
  const projectId = useGanttStore((s) => s.projectId)
  const projectName = useGanttStore((s) => s.projectName)
  const tasks = useGanttStore((s) => s.tasks)
  const jourJ = useGanttStore((s) => s.jourJ)

  const agenda = () => {
    const ics = calendrierIcs({ projectId, projectName, tasks: Object.values(tasks), jourJ, stamp: maintenantIcs() })
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${nomDeFichier(projectName)}.ics`
    document.body.append(a)
    a.click()
    a.remove()
    // Libérée trop tôt, Safari télécharge un fichier vide.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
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
      ]}
    />
  )
}
