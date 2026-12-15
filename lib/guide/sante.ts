import type { Dependency, Task } from '@/lib/gantt/types'
import { addDays, daysBetween, durationDays } from '@/lib/gantt/dates'
import { conflictingDependencies } from '@/lib/gantt/scheduling'
import { isLate } from '@/lib/gantt/summary'

/**
 * Un conseil sur LE projet qu'on regarde : « comment bien utiliser un Gantt », appliqué à ses
 * propres lignes. Chacun nomme ce qui le déclenche et, quand il y en a une, la tâche à aller voir.
 */
export interface ConseilPlanning {
  id: string
  titre: string
  detail: string
  /** La ligne à montrer (sélectionnée et ramenée à l'écran par « Voir »). */
  taskId?: string
}

/** Au-delà, une tâche se suit mal : son avancement reste vague pendant des semaines. */
export const DUREE_MAX = 14
/** Une tâche commencée depuis plus longtemps que ça, toujours à 0 %, est sans doute oubliée. */
const OUBLI_JOURS = 7
/** Une date à confirmer qui arrive dans moins de ça mérite d'être fixée. */
export const CONFIRMER_AVANT_JOURS = 30

const pluriel = (n: number, un: string, plusieurs: string) => (n > 1 ? plusieurs : un)

export function conseilsDuPlanning({ tasks, dependencies, memberCount, today }: {
  tasks: Task[]
  dependencies: Dependency[]
  memberCount: number
  today: string
}): ConseilPlanning[] {
  const out: ConseilPlanning[] = []
  const work = tasks.filter((t) => t.type === 'task')
  const milestones = tasks.filter((t) => t.type === 'milestone')
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]))

  const late = work.filter((t) => isLate(t, today)).sort((a, b) => a.endDate.localeCompare(b.endDate))
  if (late.length > 0) {
    out.push({
      id: 'retard',
      titre: `${late.length} ${pluriel(late.length, 'tâche en retard', 'tâches en retard')}`,
      detail: 'Leur date de fin est passée sans qu’elles soient finies. Mets leur avancement à jour, ou décale-les : la suite du planning suivra.',
      taskId: late[0].id,
    })
  }

  const conflicts = conflictingDependencies(byId, dependencies)
  if (conflicts.size > 0) {
    const first = dependencies.find((d) => conflicts.has(d.id))!
    out.push({
      id: 'conflit',
      titre: `${conflicts.size} ${pluriel(conflicts.size, 'lien part', 'liens partent')} à reculons`,
      detail: 'En rouge sur la frise : une tâche commence avant la fin de celle qu’elle attend. Décale-la, ou retire le lien si les deux peuvent se chevaucher.',
      taskId: first.toTaskId,
    })
  }

  const forgotten = work.find((t) => t.progress === 0 && t.startDate < today && daysBetween(t.startDate, today) > OUBLI_JOURS && !isLate(t, today))
  if (forgotten) {
    out.push({
      id: 'oubli',
      titre: `« ${forgotten.title} » est toujours à 0 %`,
      detail: `Elle a commencé il y a ${daysBetween(forgotten.startDate, today)} jours. Un avancement à jour, même approximatif, dit au groupe où vous en êtes.`,
      taskId: forgotten.id,
    })
  }

  // Une date à confirmer qui approche : le moment de la fixer. Celle d'une tâche commencée
  // compte aussi tant que la tâche dure (on sait sans doute, maintenant, si elle tient).
  const limite = addDays(today, CONFIRMER_AVANT_JOURS)
  const floues = tasks
    .filter((t) => t.type !== 'group' && t.aConfirmer && t.startDate <= limite && (t.type === 'milestone' ? t.startDate >= today : t.endDate >= today))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  if (floues.length > 0) {
    const t = floues[0]
    const ecart = daysBetween(today, t.startDate)
    const quand = ecart > 1 ? `dans ${ecart} jours` : ecart === 1 ? 'demain' : ecart === 0 ? 'aujourd’hui' : null
    const autres = floues.length - 1
    out.push({
      id: 'a-confirmer',
      titre: `La date de « ${t.title} » est toujours à confirmer`,
      detail: `${quand ? `Elle arrive ${quand}.` : 'Elle a commencé.'} Fixe-la puis décoche « Date à confirmer » dans sa fiche${t.type === 'milestone' ? '' : ', ou décale-la : ce qui en dépend suivra'}.${autres ? ` ${autres} autre${autres > 1 ? 's dates à confirmer arrivent' : ' date à confirmer arrive'} d’ici ${CONFIRMER_AVANT_JOURS} jours.` : ''}`,
      taskId: t.id,
    })
  }

  const long = work.filter((t) => durationDays(t.startDate, t.endDate) > DUREE_MAX)
    .sort((a, b) => durationDays(b.startDate, b.endDate) - durationDays(a.startDate, a.endDate))
  if (long.length > 0) {
    const t = long[0]
    out.push({
      id: 'longue',
      titre: `« ${t.title} » dure ${durationDays(t.startDate, t.endDate)} jours`,
      detail: 'Découpe-la en étapes de deux semaines au plus, rangées dans un groupe : chacune aura une fin claire, et le retard se verra tout de suite.',
      taskId: t.id,
    })
  }

  const linked = new Set(dependencies.flatMap((d) => [d.fromTaskId, d.toTaskId]))
  const lonely = milestones.find((m) => !linked.has(m.id))
  if (lonely) {
    out.push({
      id: 'jalon-seul',
      titre: `Le jalon « ${lonely.title} » n’attend rien`,
      detail: 'Relie-lui les tâches qui doivent être finies avant (tire la pastille au bout de leur barre jusqu’au losange) : s’il y a du retard, tu le verras arriver.',
      taskId: lonely.id,
    })
  }

  if (milestones.length === 0 && work.length >= 5) {
    out.push({
      id: 'sans-jalon',
      titre: 'Aucun jalon',
      detail: 'Marque d’un jalon les dates qui ne bougent pas : le jour J, une signature, un rendu. C’est vers eux que tout le reste s’organise.',
    })
  }

  if (memberCount > 1) {
    const orphans = work.filter((t) => !t.assigneeId && t.progress < 100)
    if (orphans.length > 0) {
      out.push({
        id: 'personne',
        titre: `${orphans.length} ${pluriel(orphans.length, 'tâche n’a', 'tâches n’ont')} personne`,
        detail: 'Une tâche confiée à quelqu’un avance ; une tâche « à tout le monde » attend. La personne choisie est prévenue sur son téléphone.',
        taskId: orphans[0].id,
      })
    }
  }

  return out
}
