import { format, isSameDay, subDays } from 'date-fns'
import { fr } from 'date-fns/locale'
import { parseDate } from './dates'

/**
 * L'historique des modifications d'un projet, tel que la base l'écrit (table `historique`,
 * triggers sur les tâches et les liens). Tout ce qui suit le met en phrases et le range : rien
 * n'est recalculé, la ligne dit ce qui s'est passé avec les noms de l'époque.
 */
export type ActionHistorique = 'creee' | 'modifiee' | 'supprimee' | 'lien_ajoute' | 'lien_retire'

export interface EntreeHistorique {
  id: number
  auteurId: string | null
  auteurNom: string
  action: ActionHistorique
  typeTache: string | null
  titre: string
  details: Record<string, unknown>
  createdAt: string
}

const date = (iso: unknown) => (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(iso) ? format(parseDate(iso.slice(0, 10)), 'd MMM yyyy', { locale: fr }) : '—')
const nomOuPersonne = (v: unknown) => (typeof v === 'string' && v ? v : 'personne')
const groupeOuAucun = (v: unknown) => (typeof v === 'string' && v ? `« ${v} »` : 'hors groupe')

const NATURE: Record<string, { un: string; le: string }> = {
  task: { un: 'la tâche', le: 'la tâche' },
  milestone: { un: 'le jalon', le: 'le jalon' },
  group: { un: 'le groupe', le: 'le groupe' },
}
const nature = (type: string | null) => NATURE[type ?? 'task'] ?? NATURE.task

/** Ce que l'auteur a fait, en une phrase, sans son nom (il est en tête du bloc). */
export function phraseHistorique(e: EntreeHistorique): string {
  switch (e.action) {
    case 'creee': return `a créé ${nature(e.typeTache).un} « ${e.titre} »`
    case 'supprimee': return `a supprimé ${nature(e.typeTache).le} « ${e.titre} »`
    case 'modifiee': return `a modifié « ${e.titre} »`
    case 'lien_ajoute': return `a relié « ${String(e.details.de ?? '')} » à « ${String(e.details.vers ?? '')} »`
    case 'lien_retire': return `a retiré le lien « ${String(e.details.de ?? '')} » → « ${String(e.details.vers ?? '')} »`
  }
}

const paire = (v: unknown): [unknown, unknown] | null => (Array.isArray(v) && v.length === 2 ? [v[0], v[1]] : null)

/** Le détail d'une ligne : ce qui a changé, de quoi à quoi. */
export function detailsHistorique(e: EntreeHistorique): string[] {
  const d = e.details
  if (e.action === 'creee') {
    const l: string[] = []
    if (e.typeTache === 'milestone') l.push(`le ${date(d.debut)}`)
    else if (e.typeTache !== 'group') l.push(`du ${date(d.debut)} au ${date(d.fin)}`)
    if (typeof d.groupe === 'string' && d.groupe) l.push(`dans « ${d.groupe} »`)
    return l.length ? [l.join(', ')] : []
  }
  if (e.action !== 'modifiee') return []
  const l: string[] = []
  const p = (cle: string) => paire(d[cle])
  const titre = p('titre'); if (titre) l.push(`Nom : « ${String(titre[0])} » → « ${String(titre[1])} »`)
  const debut = p('debut'); if (debut) l.push(`${e.typeTache === 'milestone' ? 'Date' : 'Début'} : ${date(debut[0])} → ${date(debut[1])}`)
  const fin = p('fin'); if (fin) l.push(`Fin : ${date(fin[0])} → ${date(fin[1])}`)
  const av = p('avancement'); if (av) l.push(`Avancement : ${String(av[0])} % → ${String(av[1])} %`)
  const resp = p('responsable'); if (resp) l.push(`Responsable : ${nomOuPersonne(resp[0])} → ${nomOuPersonne(resp[1])}`)
  const groupe = p('groupe'); if (groupe) l.push(`Groupe : ${groupeOuAucun(groupe[0])} → ${groupeOuAucun(groupe[1])}`)
  const type = p('type'); if (type) l.push(`Type : ${nature(String(type[0])).un.split(' ')[1]} → ${nature(String(type[1])).un.split(' ')[1]}`)
  if (d.notes) l.push('Compte rendu modifié')
  if (d.couleur) l.push('Couleur changée')
  const flou = p('a_confirmer'); if (flou) l.push(flou[1] ? 'Date passée « à confirmer »' : 'Date confirmée')
  return l
}

/** Un geste = les lignes d'une même personne à moins de deux minutes d'écart (un import, un déplacement qui pousse ses suivantes). */
export interface LotHistorique { cle: string; auteurNom: string; debut: string; entrees: EntreeHistorique[] }
export interface JourHistorique { cle: string; titre: string; lots: LotHistorique[] }

const ECART_LOT_MS = 2 * 60 * 1000

/** Range les lignes (les plus récentes d'abord) par jour, puis par geste. */
export function rangerHistorique(entrees: EntreeHistorique[], maintenant: Date): JourHistorique[] {
  const jours: JourHistorique[] = []
  for (const e of entrees) {
    const quand = new Date(e.createdAt)
    const cleJour = format(quand, 'yyyy-MM-dd')
    let jour = jours[jours.length - 1]
    if (!jour || jour.cle !== cleJour) {
      const titre = isSameDay(quand, maintenant) ? 'Aujourd’hui'
        : isSameDay(quand, subDays(maintenant, 1)) ? 'Hier'
        : format(quand, quand.getFullYear() === maintenant.getFullYear() ? 'EEEE d MMMM' : 'EEEE d MMMM yyyy', { locale: fr })
      jour = { cle: cleJour, titre: titre.charAt(0).toUpperCase() + titre.slice(1), lots: [] }
      jours.push(jour)
    }
    const lot = jour.lots[jour.lots.length - 1]
    const precedente = lot?.entrees[lot.entrees.length - 1]
    if (lot && precedente && precedente.auteurId === e.auteurId && new Date(precedente.createdAt).getTime() - quand.getTime() <= ECART_LOT_MS) {
      lot.entrees.push(e)
    } else {
      jour.lots.push({ cle: String(e.id), auteurNom: e.auteurNom || 'Quelqu’un', debut: e.createdAt, entrees: [e] })
    }
  }
  return jours
}

/** L'heure d'un geste : « 14 h 32 ». */
export const heureHistorique = (iso: string) => format(new Date(iso), "H 'h' mm", { locale: fr })
