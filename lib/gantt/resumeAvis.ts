import type { Dependency, Member, Task } from './types'
import { daysBetween, durationDays } from './dates'
import { isLate } from './summary'
import { ordreDeLecture } from '@/lib/export/ordre'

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
/** Les huit premiers signes de l'identifiant : assez pour retrouver la tâche à l'import. */
export const refDe = (id: string) => id.replace(/-/g, '').slice(0, 8)
const cellule = (s: string) => s.replace(/\|/g, '/').replace(/\s+/g, ' ').trim()

export function resumePourAvis({ projectName, tasks, dependencies, members, today, jourJ }: EntreeAvis): string {
  const parId = new Map(tasks.map((t) => [t.id, t]))
  const { ordre, numero, groupes: sectionsDeGroupes, horsGroupe, avant } = ordreDeLecture(tasks, dependencies)
  const nom = (id: string | null) => (id ? members.find((m) => m.userId === id)?.displayName ?? '?' : '—')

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
  // La consigne voyage AVEC le texte : collé dans n'importe quelle conversation, même neuve et
  // sans mémoire de la précédente, il dit ce qu'on attend de qui le lit.
  l.push('> **À qui relit ce planning** : donne ton avis (dates réalistes, dépendances, charge par personne, oublis, jalons), puis renvoie le planning corrigé dans ce même format, prêt à être réimporté dans BradGantt. Si tu vois des incohérences ou qu’une information te manque, ne devine pas : pose d’abord tes questions et attends les réponses avant de corriger (voir « Questions avant de corriger » en fin de texte). Explique toujours tes corrections : ce qui allait (et qu’il faut garder), ce qui n’allait pas, et pour chaque changement, pourquoi tu le fais. Donne le planning corrigé dans un bloc de code, pour qu’il se copie d’un geste. Les règles sont en fin de texte, « Pour renvoyer des corrections ».', '')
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
  const floues = ordre.filter((t) => t.type !== 'group' && t.aConfirmer)
  if (floues.length) l.push(`- Dates à confirmer (marquées « ~ ») : ${floues.map((t) => `#${numero.get(t.id)} ${t.title}`).join(', ')}`)
  const avecNotes = datees.filter((t) => t.notes?.trim()).length
  if (avecNotes) l.push(`- ${avecNotes} tâche${avecNotes > 1 ? 's ont' : ' a'} des notes (non incluses)`)
  l.push('')

  const tableau = (liste: Task[]) => {
    l.push('| # | Réf | Tâche | Type | Début | Fin | Durée | Avancement | Responsable | Dépend de |')
    l.push('|---|---|---|---|---|---|---|---|---|---|')
    for (const t of liste) {
      const jalon = t.type === 'milestone'
      const deps = (avant.get(t.id) ?? []).map((id) => (numero.has(id) ? `#${numero.get(id)}` : cellule(parId.get(id)!.title)))
      const avancement = jalon ? '—' : `${t.progress} %${isLate(t, today) ? ' (en retard)' : ''}`
      l.push(`| ${numero.get(t.id)} | ${refDe(t.id)} | ${cellule(t.title)} | ${jalon ? 'jalon' : 'tâche'} | ${t.aConfirmer ? '~' : ''}${t.startDate} | ${jalon ? '—' : t.endDate} | ${jalon ? '—' : `${durationDays(t.startDate, t.endDate)} j`} | ${avancement} | ${cellule(nom(t.assigneeId))} | ${deps.join(', ') || '—'} |`)
    }
    l.push('')
  }

  l.push('## Planning', '')
  if (horsGroupe.length) { if (groupes.length) l.push('### Hors groupe', ''); tableau(horsGroupe) }
  for (const g of sectionsDeGroupes) {
    l.push(`### ${g.chemin}`, '')
    // Un groupe qui en attend un autre : le tableau ne le dit pas (il ne liste que des tâches).
    const attend = dependencies
      .filter((d) => d.toTaskId === g.tache.id && parId.get(d.fromTaskId)?.type === 'group')
      .map((d) => `« ${parId.get(d.fromTaskId)!.title} »`)
    if (attend.length) l.push(`_Commence après la fin de ${attend.join(' et de ')}._`, '')
    if (g.dedans.length) tableau(g.dedans)
    else if (!sectionsDeGroupes.some((x) => x.tache.parentId === g.tache.id)) l.push('_Groupe vide._', '')
  }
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

  // Le mode d'emploi du retour : celui qui relit peut renvoyer une version corrigée que l'appli
  // sait importer (« Importer une correction »), à condition de garder ce format.
  // Un planning flou se corrige mal : mieux vaut une question qu'une supposition. Le dialogue
  // se fait dans la conversation, la correction ne part qu'une fois les réponses connues.
  l.push('## Questions avant de corriger', '')
  l.push('Avant toute correction, cherche les incohérences : dates impossibles, tâche qui commence avant ce dont elle dépend, avancement qui contredit les dates, doublons, intitulés ambigus, responsable absent de la liste « Personnes », jalon sans rien qui y mène. Une date marquée « ~ » est à confirmer : son imprécision n’est pas une erreur, mais demande si elle est fixée quand elle approche ou que beaucoup en dépend.', '')
  l.push('- Si tu en trouves, ou s’il te manque une information pour bien corriger, commence par une partie « ## Questions » : des questions numérotées, courtes, chacune avec ce que tu ferais par défaut. Arrête-toi là et attends les réponses ; la correction viendra ensuite.')
  l.push('- Sans question à poser, passe directement à la correction.')
  l.push('- Si l’on te répond « fais au mieux », applique tes choix par défaut et dis lesquels dans « Les corrections, une par une ».', '')
  l.push('## Pour renvoyer des corrections', '')
  l.push('Renvoie le planning corrigé dans ce même format, en entier ou seulement les lignes qui changent sous leur titre ### : l’appli l’importe et montre chaque changement avant de l’appliquer.', '')
  l.push('Avant le planning corrigé, une partie « ## Pourquoi ces corrections », en trois temps :', '')
  l.push('1. **Ce qui va bien** : ce qui est solide dans ce planning, à ne pas toucher.')
  l.push('2. **Ce qui ne va pas** : chaque problème, et ce qu’il risque de provoquer (retard, surcharge, oubli…).')
  l.push('3. **Les corrections, une par une** : pour chaque ligne changée, ajoutée ou supprimée, son # ou son nom, ce qui change, et pourquoi.', '')
  l.push('Écris ces explications en texte ou en listes, sans titre ### (réservé aux groupes du planning).', '')
  l.push('Puis le planning corrigé dans UN SEUL bloc de code (entre deux lignes ```markdown et ```), du premier titre ### au dernier tableau, sans explication dedans : il se copie d’un geste et se colle tel quel dans « Importer une correction ».', '')
  l.push('- Garde la colonne Réf : c’est elle qui identifie une tâche existante. Une ligne sans Réf est une tâche à créer.')
  l.push('- Modifiable : le nom, les dates (AAAA-MM-JJ), l’avancement (en %), le responsable (un nom de la liste « Personnes »), le groupe (en déplaçant la ligne sous un autre titre ###, ou sous un titre nouveau pour créer un groupe), et « Dépend de » (des numéros # de ce même texte).')
  l.push('- Pour supprimer une tâche, écris « supprimer » dans sa colonne Type. Une tâche absente du texte n’est pas touchée.')
  l.push('- La durée se déduit des dates : inutile de la changer.')
  l.push('- Un « ~ » collé devant la date de début (« ~2027-03-15 ») marque une date à confirmer : garde-le tant qu’elle n’est pas sûre, retire-le quand elle l’est, mets-le devant une date que tu proposes sans certitude.')


  return l.join('\n').trimEnd() + '\n'
}
