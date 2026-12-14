import type { Task } from './types'
import { addDays } from './dates'
import { isLate } from './summary'

/** Les rubriques de la vue Liste, dans l'ordre où on les lit. */
export interface ListeRangee {
  /** Les jalons à venir, en tête : ce sont les rendez-vous. */
  jalons: Task[]
  retard: Task[]
  /** Ce qui se passe d'ici sept jours : commencé, ou qui commence. */
  semaine: Task[]
  aVenir: Task[]
  fait: Task[]
}

/**
 * Range les tâches pour la vue Liste (téléphone) : on y cherche « qu'est-ce que je fais
 * maintenant ? », pas une frise. Les groupes n'y sont que le nom affiché sous une tâche.
 */
export function rangerPourListe(tasks: Task[], today: string): ListeRangee {
  const finSemaine = addDays(today, 6)
  const out: ListeRangee = { jalons: [], retard: [], semaine: [], aVenir: [], fait: [] }
  const parDebut = (a: Task, b: Task) => a.startDate.localeCompare(b.startDate) || a.sortOrder - b.sortOrder
  for (const t of tasks) {
    if (t.type === 'group') continue
    if (t.type === 'milestone') {
      if (t.startDate >= today) out.jalons.push(t)
      else out.fait.push(t)
      continue
    }
    if (t.progress >= 100) out.fait.push(t)
    else if (isLate(t, today)) out.retard.push(t)
    else if (t.startDate <= finSemaine) out.semaine.push(t)
    else out.aVenir.push(t)
  }
  out.jalons.sort(parDebut)
  out.retard.sort((a, b) => a.endDate.localeCompare(b.endDate))
  out.semaine.sort(parDebut)
  out.aVenir.sort(parDebut)
  out.fait.sort((a, b) => b.endDate.localeCompare(a.endDate))
  return out
}
