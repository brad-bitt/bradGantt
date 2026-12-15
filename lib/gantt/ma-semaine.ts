import { addDays } from './dates'

export interface TacheDeLaSemaine {
  id: string
  projectId: string
  projectName: string
  title: string
  type: 'task' | 'milestone' | 'group'
  startDate: string
  endDate: string
  progress: number
  color: string
  assigneeId: string | null
  aConfirmer?: boolean
}

export interface MaSemaine {
  retard: TacheDeLaSemaine[]
  semaine: TacheDeLaSemaine[]
  prochaine: TacheDeLaSemaine[]
  jalons: TacheDeLaSemaine[]
}

/**
 * « Ma semaine » : mes tâches de tous les projets — en retard, en cours ou qui commencent d'ici
 * sept jours, puis la semaine d'après — et les jalons des quatorze prochains jours de mes projets.
 */
export function maSemaine(taches: TacheDeLaSemaine[], moi: string, today: string): MaSemaine {
  const fin1 = addDays(today, 6)
  const fin2 = addDays(today, 13)
  const out: MaSemaine = { retard: [], semaine: [], prochaine: [], jalons: [] }
  for (const t of taches) {
    if (t.type === 'milestone') {
      if (t.startDate >= today && t.startDate <= fin2) out.jalons.push(t)
      continue
    }
    if (t.type !== 'task' || t.assigneeId !== moi || t.progress >= 100) continue
    if (t.endDate < today) out.retard.push(t)
    else if (t.startDate <= fin1) out.semaine.push(t)
    else if (t.startDate <= fin2) out.prochaine.push(t)
  }
  const tri = (a: TacheDeLaSemaine, b: TacheDeLaSemaine) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title)
  out.retard.sort((a, b) => a.endDate.localeCompare(b.endDate))
  out.semaine.sort((a, b) => a.endDate.localeCompare(b.endDate))
  out.prochaine.sort(tri)
  out.jalons.sort(tri)
  return out
}
