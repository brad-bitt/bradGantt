import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import type { Dependency, Task } from './types'
import { durationDays, parseDate } from './dates'
import { pushSuccessors, resizeDates, shiftDates } from './scheduling'

export type GesteGlisser = 'move' | 'resize-start' | 'resize-end'

const jour = (iso: string) => format(parseDate(iso), 'EEE d MMM', { locale: fr })

/**
 * La question posée au relâchement d'une barre glissée : où la tâche atterrit, et ce que le geste
 * emmène avec elle. Calculée avec les MÊMES règles que l'aperçu et la commande (`shiftDates`,
 * `resizeDates`, `pushSuccessors`) : la fenêtre ne peut pas annoncer autre chose que ce qui sera
 * écrit.
 */
export function questionGlisser(
  tasks: Record<string, Task>,
  deps: Dependency[],
  taskId: string,
  geste: GesteGlisser,
  deltaDays: number,
): { message: string; detail: string } | null {
  const t = tasks[taskId]
  if (!t || deltaDays === 0) return null
  const dates = geste === 'move' ? shiftDates(t, deltaDays) : resizeDates(t, geste === 'resize-start' ? 'start' : 'end', deltaDays)
  const jalon = t.type === 'milestone'
  const ou = jalon || dates.startDate === dates.endDate
    ? `le ${jour(dates.startDate)}`
    : `du ${jour(dates.startDate)} au ${jour(dates.endDate)} (${durationDays(dates.startDate, dates.endDate)} jours)`
  const suivantes = Object.keys(pushSuccessors(tasks, deps, { [taskId]: dates })).length
  const decalees = suivantes === 0
    ? ''
    : suivantes === 1 ? ' Une tâche qui en dépend est décalée avec elle.' : ` ${suivantes} tâches qui en dépendent sont décalées avec elle.`
  return {
    message: geste === 'move' ? `Laisser « ${t.title} » ici ?` : `Garder la nouvelle durée de « ${t.title} » ?`,
    // Une date abrégée finit déjà par un point (« 20 déc. ») : pas de second point.
    detail: `${jalon ? 'Jalon' : 'Tâche'} ${ou}${ou.endsWith('.') ? '' : '.'}${decalees}`,
  }
}
