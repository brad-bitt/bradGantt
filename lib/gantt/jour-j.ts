import { daysBetween } from './dates'

/**
 * Le compte à rebours d'un jour J : « J-42 », « Jour J », puis « J+3 » une fois passé. On le dit
 * comme on le dit à voix haute avant un mariage ou un départ.
 */
export function compteARebours(jourJ: string | null | undefined, today: string): string | null {
  if (!jourJ) return null
  const n = daysBetween(today, jourJ)
  if (n === 0) return 'Jour J'
  return n > 0 ? `J-${n}` : `J+${-n}`
}

/** La même chose, en phrase : « dans 42 jours », « demain », « aujourd'hui », « il y a 3 jours ». */
export function phraseJourJ(jourJ: string, today: string): string {
  const n = daysBetween(today, jourJ)
  if (n === 0) return 'aujourd’hui'
  if (n === 1) return 'demain'
  if (n === -1) return 'hier'
  return n > 0 ? `dans ${n} jours` : `il y a ${-n} jours`
}
