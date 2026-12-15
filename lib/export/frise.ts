import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { computeLayout } from '@/lib/gantt/layout'
import { PX_PER_DAY, ROW_HEIGHT, arrowPath, dateToX, monthCells } from '@/lib/gantt/geometry'
import { addDays, daysBetween, parseDate } from '@/lib/gantt/dates'
import { groupProgress, isLate } from '@/lib/gantt/summary'
import type { Dependency, Task, Zoom } from '@/lib/gantt/types'

/**
 * La frise ENTIÈRE en un SVG autonome : couleurs écrites en clair et polices du système, parce
 * qu'il sort de l'appli — collé dans une présentation, changé en image, imprimé. Ni variable CSS
 * ni police web : une image SVG ne voit ni la feuille de style ni les polices de la page.
 * Même dessin pour la page d'impression, l'image PNG et la diapositive du PowerPoint.
 */
export const COULEURS = {
  fond: '#FFFFFF',
  encre: '#2A2622',
  encreDouce: '#746D62',
  filet: '#DED7C8',
  jourJ: '#3ECF8E',
  retard: '#C8321F',
} as const

const POLICE = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
const LIBELLES = 260
const ENTETE_MOIS = 36
const TITRE = 64
const LEGENDE = 40
/** L'air laissé avant le début et après la fin du projet, en jours. */
const MARGE_JOURS = 4

export interface EntreeFrise {
  nom: string
  tasks: Task[]
  dependencies: Dependency[]
  today: string
  jourJ: string | null
  /** Titre et légende dans l'image : oui pour une image seule, non quand la page les porte. */
  cadre?: boolean
  /** Le titre seul : une diapositive a déjà le sien, la légende reste utile. */
  titre?: boolean
}

export interface Frise { svg: string; largeur: number; hauteur: number; zoom: Zoom }

const echapper = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Le zoom qui fait tenir le projet en largeur : jour pour un mois, semaine jusqu'à 5 mois, mois au-delà. */
export function zoomPourDuree(jours: number): Zoom {
  return jours <= 40 ? 'day' : jours <= 160 ? 'week' : 'month'
}

export function dessinerFrise({ nom, tasks, dependencies, today, jourJ, cadre = true, titre = cadre }: EntreeFrise): Frise {
  const datees = tasks.filter((t) => t.type !== 'group')
  const debut = datees.map((t) => t.startDate).sort()[0]
  const fin = datees.map((t) => t.endDate).sort().at(-1)
  const zoom = zoomPourDuree(debut && fin ? daysBetween(debut, fin) : 30)
  const data = {
    tasks: Object.fromEntries(tasks.map((t) => [t.id, t])),
    dependencies: Object.fromEntries(dependencies.map((d) => [d.id, d])),
  }
  // Une plage serrée sur le projet (et non sur aujourd'hui ± 30 jours) : on montre le plan.
  const layout = computeLayout(data, null, zoom, debut ?? today, 0, jourJ)
  // La plage du calcul garde un mois de marge de chaque côté : sur une image, c'est du vide.
  // On recadre sur le projet (et le jour J), avec quelques jours d'air.
  const derniere = [fin, jourJ].filter((x): x is string => !!x).sort().at(-1)
  const x0 = debut ? Math.max(0, dateToX(addDays(debut, -MARGE_JOURS), layout.range, zoom)) : 0
  const x1 = derniere ? Math.min(layout.width, dateToX(addDays(derniere, MARGE_JOURS + 1), layout.range, zoom)) : layout.width
  const frise = Math.max(x1 - x0, 1)
  const haut = titre ? TITRE : 0
  const largeur = LIBELLES + frise
  const corps = ENTETE_MOIS + Math.max(layout.rows.length, 1) * ROW_HEIGHT
  const hauteur = haut + corps + (cadre ? LEGENDE : 0)
  const demiJour = PX_PER_DAY[zoom] / 2
  const enX = (iso: string) => dateToX(iso, layout.range, zoom)
  const o: string[] = []
  const c = COULEURS

  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largeur} ${hauteur}" width="${largeur}" height="${hauteur}" font-family="${POLICE}">`)
  o.push(`<rect width="${largeur}" height="${hauteur}" fill="${c.fond}"/>`)
  if (titre) {
    o.push(`<text x="16" y="38" font-size="24" font-weight="700" fill="${c.encre}">${echapper(nom)}</text>`)
    o.push(`<text x="${largeur - 16}" y="38" font-size="14" text-anchor="end" fill="${c.encreDouce}">Au ${echapper(format(parseDate(today), 'd MMMM yyyy', { locale: fr }))}</text>`)
  }
  o.push(`<g transform="translate(0 ${haut})">`)
  // Les rangées et leurs noms, sur toute la largeur.
  for (const row of layout.rows) {
    const y = ENTETE_MOIS + row.index * ROW_HEIGHT
    const t = layout.effective[row.task.id] ?? row.task
    const titre = `${t.aConfirmer && t.type !== 'group' ? '~ ' : ''}${t.title}`
    const libelle = titre.length > 30 ? `${titre.slice(0, 29)}…` : titre
    if (row.index % 2 === 1) o.push(`<rect x="0" y="${y}" width="${largeur}" height="${ROW_HEIGHT}" fill="${c.encre}" fill-opacity="0.025"/>`)
    o.push(`<text x="${12 + row.depth * 16}" y="${y + ROW_HEIGHT / 2 + 5}" font-size="14" font-weight="${t.type === 'group' ? 700 : 400}" fill="${c.encre}">${echapper(libelle)}</text>`)
  }
  o.push(`<line x1="0" x2="${largeur}" y1="${ENTETE_MOIS}" y2="${ENTETE_MOIS}" stroke="${c.filet}"/>`)

  // La frise, dans sa fenêtre recadrée : un SVG imbriqué rogne et décale d'un coup.
  o.push(`<svg x="${LIBELLES}" y="0" width="${frise}" height="${corps}" viewBox="${x0} 0 ${frise} ${corps}" overflow="hidden">`)
  // Un motif de hachures par couleur de tâche à confirmer : un SVG autonome n'a pas de CSS.
  const couleursFloues = [...new Set(datees.filter((t) => t.aConfirmer && t.type === 'task').map((t) => t.color))]
  const hachure = (couleur: string) => couleursFloues.indexOf(couleur)
  if (couleursFloues.length) {
    o.push('<defs>', ...couleursFloues.map((couleur, i) =>
      `<pattern id="hachures-${i}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="8" fill="${couleur}" fill-opacity="0.55"/></pattern>`), '</defs>')
  }
  monthCells(layout.range, zoom).forEach((m, i) => {
    if (m.x + m.width <= x0 || m.x >= x1) return
    if (i % 2 === 1) o.push(`<rect x="${m.x}" y="0" width="${m.width}" height="${corps}" fill="${c.encre}" fill-opacity="0.03"/>`)
    o.push(`<line x1="${m.x}" x2="${m.x}" y1="0" y2="${corps}" stroke="${c.filet}"/>`)
    // Un mois coupé par le recadrage garde son nom, posé au bord de la fenêtre — s'il en reste
    // assez pour l'écrire sans chevaucher le mois suivant.
    if (Math.min(m.x + m.width, x1) - Math.max(m.x, x0) >= 96) {
      o.push(`<text x="${Math.max(m.x, x0) + 6}" y="22" font-size="13" fill="${c.encreDouce}">${echapper(m.label)}</text>`)
    }
  })
  for (const row of layout.rows) {
    const y = ENTETE_MOIS + row.index * ROW_HEIGHT
    const r = layout.rects[row.task.id]
    const t = layout.effective[row.task.id] ?? row.task
    if (!r) continue
    if (t.type === 'milestone') {
      const cx = r.x + r.width / 2, cy = y + ROW_HEIGHT / 2
      // Date à confirmer : losange creux, contour en pointillés.
      o.push(t.aConfirmer
        ? `<rect x="${cx - 7}" y="${cy - 7}" width="14" height="14" rx="3" fill="${c.fond}" stroke="${t.color}" stroke-width="2.5" stroke-dasharray="3 2" transform="rotate(45 ${cx} ${cy})"/>`
        : `<rect x="${cx - 8}" y="${cy - 8}" width="16" height="16" rx="3" fill="${t.color}" transform="rotate(45 ${cx} ${cy})"/>`)
    } else if (t.type === 'group') {
      const enfants = layout.rows.filter((x) => x.task.parentId === t.id).map((x) => layout.effective[x.task.id] ?? x.task)
      const p = groupProgress(enfants) ?? 0
      o.push(`<rect x="${r.x}" y="${y + ROW_HEIGHT / 2 - 4}" width="${r.width}" height="8" rx="4" fill="${t.color}" fill-opacity="0.3"/>`)
      o.push(`<rect x="${r.x}" y="${y + ROW_HEIGHT / 2 - 4}" width="${(r.width * p) / 100}" height="8" rx="4" fill="${t.color}"/>`)
    } else {
      const retard = isLate(t, today)
      o.push(`<rect x="${r.x}" y="${y + 10}" width="${r.width}" height="${ROW_HEIGHT - 20}" rx="4" fill="${t.color}" fill-opacity="0.22" stroke="${retard ? c.retard : t.color}" stroke-opacity="${retard ? 1 : 0.5}" stroke-width="${retard ? 2 : 1}"${t.aConfirmer ? ' stroke-dasharray="4 3"' : ''}/>`)
      // Date à confirmer : des hachures de sa couleur par-dessus la teinte.
      if (t.aConfirmer) o.push(`<rect x="${r.x}" y="${y + 10}" width="${r.width}" height="${ROW_HEIGHT - 20}" rx="4" fill="url(#hachures-${hachure(t.color)})"/>`)
      o.push(`<rect x="${r.x}" y="${y + 10}" width="4" height="${ROW_HEIGHT - 20}" fill="${t.color}"/>`)
      o.push(`<rect x="${r.x}" y="${y + ROW_HEIGHT - 13}" width="${(r.width * t.progress) / 100}" height="3" fill="${t.color}"/>`)
    }
  }
  o.push(`<g transform="translate(0 ${ENTETE_MOIS})">`)
  for (const d of dependencies) {
    const a = layout.rects[d.fromTaskId], b = layout.rects[d.toTaskId]
    if (a && b) o.push(`<path d="${arrowPath(a, b)}" fill="none" stroke="${c.encreDouce}" stroke-width="1.2" stroke-opacity="0.7"/>`)
  }
  o.push('</g>')
  if (today >= layout.range.start && today <= layout.range.end) {
    o.push(`<line x1="${enX(today) + demiJour}" x2="${enX(today) + demiJour}" y1="${ENTETE_MOIS}" y2="${corps}" stroke="${c.encre}" stroke-width="2"/>`)
  }
  if (jourJ && jourJ >= layout.range.start && jourJ <= layout.range.end) {
    const x = enX(jourJ) + demiJour
    o.push(`<line x1="${x}" x2="${x}" y1="${ENTETE_MOIS}" y2="${corps}" stroke="${c.jourJ}" stroke-width="4"/>`)
    o.push(`<text x="${x + 6}" y="${ENTETE_MOIS - 8}" font-size="13" font-weight="700" fill="${c.encre}">Jour J</text>`)
  }
  o.push('</svg>')
  o.push(`<line x1="${LIBELLES}" x2="${LIBELLES}" y1="0" y2="${corps}" stroke="${c.filet}"/>`)
  o.push('</g>')

  if (cadre) {
    const y = haut + corps + 26
    const legende = [
      `<line x1="16" x2="16" y1="${y - 12}" y2="${y + 4}" stroke="${c.encre}" stroke-width="2"/><text x="24" y="${y}" font-size="13" fill="${c.encreDouce}">aujourd’hui</text>`,
      `<rect x="112" y="${y - 12}" width="22" height="14" rx="3" fill="none" stroke="${c.retard}" stroke-width="2"/><text x="140" y="${y}" font-size="13" fill="${c.encreDouce}">en retard</text>`,
      `<rect x="222" y="${y - 10}" width="10" height="10" rx="2" fill="${c.encreDouce}" transform="rotate(45 227 ${y - 5})"/><text x="240" y="${y}" font-size="13" fill="${c.encreDouce}">jalon</text>`,
    ]
    if (jourJ) legende.push(`<line x1="300" x2="300" y1="${y - 12}" y2="${y + 4}" stroke="${c.jourJ}" stroke-width="4"/><text x="308" y="${y}" font-size="13" fill="${c.encreDouce}">jour J</text>`)
    if (datees.some((t) => t.aConfirmer)) {
      const x = jourJ ? 372 : 300
      legende.push(`<rect x="${x}" y="${y - 12}" width="22" height="14" rx="3" fill="none" stroke="${c.encreDouce}" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${x + 28}" y="${y}" font-size="13" fill="${c.encreDouce}">~ date à confirmer</text>`)
    }
    o.push(...legende)
  }
  o.push('</svg>')
  return { svg: o.join(''), largeur, hauteur, zoom }
}
