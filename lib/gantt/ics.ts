import type { Task } from './types'
import { addDays } from './dates'
import { sansMarques } from '@/lib/notes/miseEnPage'

/** Une ligne iCalendar : on échappe ce que la norme réserve (RFC 5545 §3.3.11). */
const echapper = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const jour = (iso: string) => iso.replace(/-/g, '')

/** Coupe les lignes à 75 octets environ, comme l'exige la norme (on reste prudent en caractères). */
function plier(ligne: string): string {
  const out: string[] = []
  let reste = ligne
  while (reste.length > 73) {
    out.push(reste.slice(0, 73))
    reste = ' ' + reste.slice(73)
  }
  out.push(reste)
  return out.join('\r\n')
}

/**
 * Le projet en fichier d'agenda (.ics) : une journée entière par tâche et par jalon, le jour J en
 * plus. Les groupes n'y vont pas (leurs tâches y sont). À importer dans Google Agenda,
 * Calendrier de l'iPhone ou Outlook. `stamp` : l'instant d'export, au format iCalendar UTC.
 */
export function calendrierIcs({ projectId, projectName, tasks, jourJ, stamp }: {
  projectId: string
  projectName: string
  tasks: Task[]
  jourJ?: string | null
  stamp: string
}): string {
  const lignes = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BradGantt//FR',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${echapper(projectName)}`,
  ]
  const evenement = (uid: string, debut: string, fin: string, titre: string, description?: string) => {
    lignes.push(
      'BEGIN:VEVENT',
      `UID:${uid}@bradgantt`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${jour(debut)}`,
      // La fin d'un évènement « journée entière » est EXCLUSIVE : le lendemain du dernier jour.
      `DTEND;VALUE=DATE:${jour(addDays(fin, 1))}`,
      `SUMMARY:${echapper(titre)}`,
      ...(description ? [`DESCRIPTION:${echapper(description)}`] : []),
      'END:VEVENT',
    )
  }
  for (const t of tasks) {
    if (t.type === 'group') continue
    // « ~ » : une date à confirmer se lit « vers le… » jusque dans l'agenda.
    const titre = `${t.aConfirmer ? '~ ' : ''}${t.type === 'milestone' ? `◆ ${t.title}` : t.title}`
    // Les notes partent sans leurs marques (`**`, `#`…) : un agenda ne les dessine pas.
    evenement(t.id, t.startDate, t.type === 'milestone' ? t.startDate : t.endDate, titre,
      [projectName, t.aConfirmer && 'Date à confirmer', t.notes && sansMarques(t.notes)].filter(Boolean).join('\n'))
  }
  if (jourJ) evenement(`${projectId}-jour-j`, jourJ, jourJ, `Jour J · ${projectName}`)
  lignes.push('END:VCALENDAR')
  return lignes.map(plier).join('\r\n') + '\r\n'
}
