import type { Dependency, Member, Task } from './types'
import { daysBetween, durationDays } from './dates'
import { isLate } from './summary'

/**
 * Le projet en texte, pour demander un avis à quelqu'un (ou à une IA) qui n'a pas l'appli :
 * du Markdown qui se colle dans une conversation. Dates en AAAA-MM-JJ, fin incluse : aucune
 * ambiguïté de format. Les notes des tâches n'en font PAS partie — adresses, téléphones, devis :
 * ce qu'on partage pour un avis, c'est le planning, pas son carnet.
 */
export interface EntreeAvis {
  projectName: string
  tasks: Task[]
  dependencies: Dependency[]
  members: Member[]
  today: string
  jourJ: string | null
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const cellule = (s: string) => s.replace(/\|/g, '/').replace(/\s+/g, ' ').trim()

export function resumePourAvis({ projectName, tasks, dependencies, members, today, jourJ }: EntreeAvis): string {
  const parId = new Map(tasks.map((t) => [t.id, t]))
  const enfants = new Map<string | null, Task[]>()
  for (const t of tasks) {
    // Un parent disparu : la tâche remonte au premier niveau plutôt que de se perdre.
    const parent = t.parentId && parId.has(t.parentId) ? t.parentId : null
    enfants.set(parent, [...(enfants.get(parent) ?? []), t])
  }
  for (const liste of enfants.values()) liste.sort((a, b) => a.sortOrder - b.sortOrder)

  // Numéros dans l'ordre de lecture, pour que « Dépend de » se lise sans identifiants.
  const ordre: Task[] = []
  // Même ordre que l'impression plus bas : hors groupe d'abord, puis chaque groupe à la suite.
  const horsGroupes = (parent: string | null) => (enfants.get(parent) ?? []).filter((t) => t.type !== 'group')
  const sousGroupes = (parent: string | null) => (enfants.get(parent) ?? []).filter((t) => t.type === 'group')
  const parcourir = (parent: string | null) => {
    for (const g of sousGroupes(parent)) { ordre.push(...horsGroupes(g.id)); parcourir(g.id) }
  }
  ordre.push(...horsGroupes(null))
  parcourir(null)
  const numero = new Map(ordre.map((t, i) => [t.id, i + 1]))
  const nom = (id: string | null) => (id ? members.find((m) => m.userId === id)?.displayName ?? '?' : '—')

  const avant = new Map<string, string[]>()
  for (const d of dependencies) {
    if (!parId.has(d.fromTaskId) || !parId.has(d.toTaskId)) continue
    avant.set(d.toTaskId, [...(avant.get(d.toTaskId) ?? []), d.fromTaskId])
  }

  const datees = tasks.filter((t) => t.type !== 'group')
  const simples = datees.filter((t) => t.type === 'task')
  const jalons = datees.filter((t) => t.type === 'milestone')
  const groupes = tasks.filter((t) => t.type === 'group')
  const retards = ordre.filter((t) => isLate(t, today))
  const debut = datees.reduce<string | null>((m, t) => (m === null || t.startDate < m ? t.startDate : m), null)
  const fin = datees.reduce<string | null>((m, t) => (m === null || t.endDate > m ? t.endDate : m), null)
  const moyenne = simples.length ? Math.round(simples.reduce((s, t) => s + t.progress, 0) / simples.length) : 0

  const l: string[] = []
  l.push(`# Diagramme de Gantt : ${projectName}`, '')
  l.push(`Exporté depuis BradGantt le ${today}. Dates au format AAAA-MM-JJ, fin incluse.`, '')
  l.push('## En bref', '')
  if (debut && fin) l.push(`- Période : ${debut} → ${fin} (${durationDays(debut, fin)} jours)`)
  if (jourJ) {
    const ecart = daysBetween(today, jourJ)
    l.push(`- Jour J : ${jourJ} (${ecart >= 0 ? `dans ${ecart} jours` : `passé depuis ${-ecart} jours`})`)
  }
  l.push(`- ${[pluriel(simples.length, 'tâche'), pluriel(jalons.length, 'jalon'), pluriel(groupes.length, 'groupe'), pluriel(dependencies.length, 'dépendance')].join(', ')}`)
  l.push(`- Avancement moyen des tâches : ${moyenne} %`)
  l.push(`- En retard : ${retards.length ? retards.map((t) => `#${numero.get(t.id)} ${t.title}`).join(', ') : 'aucune'}`)
  l.push(`- Personnes : ${members.length ? members.map((m) => m.displayName).join(', ') : '—'}`)
  const sansResponsable = simples.filter((t) => !t.assigneeId).length
  if (sansResponsable) l.push(`- Sans responsable : ${sansResponsable} tâche${sansResponsable > 1 ? 's' : ''}`)
  const avecNotes = datees.filter((t) => t.notes?.trim()).length
  if (avecNotes) l.push(`- ${avecNotes} tâche${avecNotes > 1 ? 's ont' : ' a'} des notes (non incluses)`)
  l.push('')

  const tableau = (liste: Task[]) => {
    l.push('| # | Tâche | Type | Début | Fin | Durée | Avancement | Responsable | Dépend de |')
    l.push('|---|---|---|---|---|---|---|---|---|')
    for (const t of liste) {
      const jalon = t.type === 'milestone'
      const deps = (avant.get(t.id) ?? []).map((id) => (numero.has(id) ? `#${numero.get(id)}` : cellule(parId.get(id)!.title)))
      const avancement = jalon ? '—' : `${t.progress} %${isLate(t, today) ? ' (en retard)' : ''}`
      l.push(`| ${numero.get(t.id)} | ${cellule(t.title)} | ${jalon ? 'jalon' : 'tâche'} | ${t.startDate} | ${jalon ? '—' : t.endDate} | ${jalon ? '—' : `${durationDays(t.startDate, t.endDate)} j`} | ${avancement} | ${cellule(nom(t.assigneeId))} | ${deps.join(', ') || '—'} |`)
    }
    l.push('')
  }

  l.push('## Planning', '')
  const libres = (enfants.get(null) ?? []).filter((t) => t.type !== 'group')
  if (libres.length) { if (groupes.length) l.push('### Hors groupe', ''); tableau(libres) }
  const sections = (parent: string | null, chemin: string[]) => {
    for (const g of (enfants.get(parent) ?? []).filter((t) => t.type === 'group')) {
      const titre = [...chemin, g.title]
      l.push(`### ${titre.join(' › ')}`, '')
      const dedans = (enfants.get(g.id) ?? []).filter((t) => t.type !== 'group')
      if (dedans.length) tableau(dedans)
      else if (!(enfants.get(g.id) ?? []).length) l.push('_Groupe vide._', '')
      sections(g.id, titre)
    }
  }
  sections(null, [])
  if (!datees.length) l.push('_Aucune tâche pour l’instant._', '')

  // Ce que l'appli ne montre pas d'un coup d'œil : une tâche qui commence avant la fin de ce
  // dont elle dépend.
  const chevauchements = dependencies.flatMap((d) => {
    const a = parId.get(d.fromTaskId), b = parId.get(d.toTaskId)
    if (!a || !b || a.type === 'group' || b.type === 'group') return []
    // Après un jalon, on peut commencer le jour même ; après une tâche, le lendemain.
    if (a.type === 'milestone' ? b.startDate >= a.endDate : b.startDate > a.endDate) return []
    return [`- #${numero.get(b.id)} ${b.title} commence le ${b.startDate}, avant la fin de #${numero.get(a.id)} ${a.title} (${a.endDate})`]
  })
  if (chevauchements.length) l.push('## Dépendances qui se chevauchent', '', ...chevauchements, '')

  return l.join('\n').trimEnd() + '\n'
}
