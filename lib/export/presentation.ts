import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { addDays, daysBetween, parseDate } from '@/lib/gantt/dates'
import { isLate, projectSummary } from '@/lib/gantt/summary'
import type { Dependency, Member, Task } from '@/lib/gantt/types'
import { ordreDeLecture } from './ordre'
import { statutDe } from './tableur'

/**
 * Ce que dit la présentation, sans la bibliothèque qui la dessine : testable, et la
 * bibliothèque (lourde) n'est chargée qu'au moment d'exporter. Cinq temps, dans l'ordre où
 * l'on présente un planning : le projet en chiffres, la frise, les jalons, le détail, et ce qui
 * demande une décision.
 */
export interface EntreePresentation {
  nom: string
  tasks: Task[]
  dependencies: Dependency[]
  members: Member[]
  today: string
  jourJ: string | null
}

export interface LignePlanning {
  numero: number
  tache: string
  groupe: string
  responsable: string
  debut: string
  fin: string
  avancement: string
  retard: boolean
}

export interface ContenuPresentation {
  titre: string
  sousTitre: string
  chiffres: { valeur: string; libelle: string; alerte?: boolean }[]
  jalons: { titre: string; date: string; statut: string }[]
  /** Le planning coupé en pages de `LIGNES_PAR_DIAPO` lignes. */
  planning: LignePlanning[][]
  attention: string[]
}

export const LIGNES_PAR_DIAPO = 12

const jourCourt = (iso: string) => format(parseDate(iso), 'd MMM yyyy', { locale: fr })
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

export function contenuPresentation({ nom, tasks, dependencies, members, today, jourJ }: EntreePresentation): ContenuPresentation {
  const resume = projectSummary(tasks, today)
  const { ordre, numero, groupe } = ordreDeLecture(tasks, dependencies)
  const nomDe = (id: string | null) => (id ? members.find((m) => m.userId === id)?.displayName ?? '—' : '—')

  const periode = resume.range ? `${jourCourt(resume.range.start)} → ${jourCourt(resume.range.end)}` : 'Pas encore de dates'
  const chiffres: ContenuPresentation['chiffres'] = [
    { valeur: `${resume.progress} %`, libelle: 'avancement' },
    { valeur: String(resume.taskCount), libelle: resume.taskCount > 1 ? 'tâches' : 'tâche' },
    { valeur: String(resume.lateCount), libelle: 'en retard', alerte: resume.lateCount > 0 },
  ]
  if (jourJ) {
    const ecart = daysBetween(today, jourJ)
    chiffres.push(ecart >= 0
      ? { valeur: `J-${ecart}`, libelle: `jour J, ${jourCourt(jourJ)}` }
      : { valeur: `J+${-ecart}`, libelle: `jour J passé, ${jourCourt(jourJ)}` })
  } else {
    chiffres.push({ valeur: String(resume.milestoneCount), libelle: resume.milestoneCount > 1 ? 'jalons' : 'jalon' })
  }

  const jalons = ordre
    .filter((t) => t.type === 'milestone')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((t) => ({ titre: t.title, date: `${t.aConfirmer ? '~ ' : ''}${jourCourt(t.startDate)}`, statut: statutDe(t, today) }))

  const lignes: LignePlanning[] = ordre
    .filter((t) => t.type === 'task')
    .map((t) => ({
      numero: numero.get(t.id)!,
      tache: t.title,
      groupe: groupe.get(t.id) ?? '',
      responsable: nomDe(t.assigneeId),
      debut: `${t.aConfirmer ? '~ ' : ''}${jourCourt(t.startDate)}`,
      fin: jourCourt(t.endDate),
      avancement: `${t.progress} %`,
      retard: isLate(t, today),
    }))
  const planning: LignePlanning[][] = []
  for (let i = 0; i < lignes.length; i += LIGNES_PAR_DIAPO) planning.push(lignes.slice(i, i + LIGNES_PAR_DIAPO))

  const attention: string[] = []
  for (const t of ordre.filter((x) => isLate(x, today))) {
    attention.push(`En retard : ${t.title} (fin prévue le ${jourCourt(t.endDate)}, ${t.progress} %)`)
  }
  const parId = new Map(tasks.map((t) => [t.id, t]))
  for (const d of dependencies) {
    const a = parId.get(d.fromTaskId), b = parId.get(d.toTaskId)
    if (!a || !b || a.type === 'group' || b.type === 'group') continue
    if (a.type === 'milestone' ? b.startDate >= a.endDate : b.startDate > a.endDate) continue
    attention.push(`${b.title} commence avant la fin de ${a.title}`)
  }
  const dans14 = addDays(today, 14)
  for (const t of ordre.filter((x) => x.type === 'milestone' && x.startDate >= today && x.startDate <= dans14)) {
    attention.push(`Jalon proche : ${t.title}, le ${jourCourt(t.startDate)}`)
  }
  const aConfirmer = ordre.filter((t) => t.type !== 'group' && t.aConfirmer && t.endDate >= today)
  if (aConfirmer.length) {
    attention.push(`Date${aConfirmer.length > 1 ? 's' : ''} à confirmer : ${aConfirmer.slice(0, 3).map((t) => t.title).join(', ')}${aConfirmer.length > 3 ? ` et ${aConfirmer.length - 3} autre${aConfirmer.length > 4 ? 's' : ''}` : ''}`)
  }
  const sansResponsable = ordre.filter((t) => t.type === 'task' && !t.assigneeId && t.progress < 100).length
  if (sansResponsable) attention.push(`${pluriel(sansResponsable, 'tâche')} sans responsable`)

  return {
    titre: nom,
    sousTitre: `${periode} · point au ${jourCourt(today)}`,
    chiffres,
    jalons,
    planning,
    attention,
  }
}

/** Les couleurs de la présentation, sans « # » comme les attend PowerPoint. */
const P = { encre: '2A2622', douce: '746D62', filet: 'DED7C8', fond: 'FFFFFF', papier: 'F6F3EC', or: 'F2C319', rouge: 'C8321F' }
const POLICE = 'Arial'

/** Fabrique le fichier .pptx (16:9). `image` : la frise en PNG (data URL) et sa taille en pixels. */
export async function fichierPresentation(
  c: ContenuPresentation,
  image: { dataUrl: string; largeur: number; hauteur: number } | null,
): Promise<Blob> {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE' // 13,33 × 7,5 pouces
  pptx.title = c.titre
  pptx.company = 'BradGantt'

  const titreDiapo = (s: ReturnType<typeof pptx.addSlide>, texte: string) => {
    s.background = { color: P.fond }
    s.addShape('rect', { x: 0.5, y: 0.45, w: 0.08, h: 0.5, fill: { color: P.or }, line: { color: P.or } })
    s.addText(texte, { x: 0.7, y: 0.35, w: 11.5, h: 0.7, fontFace: POLICE, fontSize: 26, bold: true, color: P.encre })
    s.addText(c.titre, { x: 0.5, y: 6.95, w: 12.3, h: 0.35, fontFace: POLICE, fontSize: 10, color: P.douce })
  }

  // 1. Le projet en chiffres.
  const une = pptx.addSlide()
  une.background = { color: P.papier }
  une.addShape('rect', { x: 0.6, y: 1.35, w: 1.2, h: 0.1, fill: { color: P.or }, line: { color: P.or } })
  une.addText(c.titre, { x: 0.6, y: 1.6, w: 12, h: 1.3, fontFace: POLICE, fontSize: 40, bold: true, color: P.encre, valign: 'top' })
  une.addText(c.sousTitre, { x: 0.6, y: 2.9, w: 12, h: 0.5, fontFace: POLICE, fontSize: 16, color: P.douce })
  c.chiffres.forEach((ch, i) => {
    const x = 0.6 + i * 3.05
    une.addShape('roundRect', { x, y: 4.2, w: 2.85, h: 1.7, fill: { color: P.fond }, line: { color: P.filet }, rectRadius: 0.08 })
    une.addText(ch.valeur, { x: x + 0.2, y: 4.35, w: 2.5, h: 0.85, fontFace: POLICE, fontSize: 34, bold: true, color: ch.alerte ? P.rouge : P.encre })
    une.addText(ch.libelle, { x: x + 0.2, y: 5.2, w: 2.5, h: 0.5, fontFace: POLICE, fontSize: 14, color: P.douce })
  })

  // 2. La frise.
  if (image) {
    const s = pptx.addSlide()
    titreDiapo(s, 'Le planning')
    const zone = { x: 0.5, y: 1.25, w: 12.33, h: 5.55 }
    const ratio = image.largeur / image.hauteur
    const w = Math.min(zone.w, zone.h * ratio)
    const h = w / ratio
    s.addImage({ data: image.dataUrl, x: zone.x + (zone.w - w) / 2, y: zone.y + (zone.h - h) / 2, w, h })
  }

  const entete = (textes: string[]) =>
    textes.map((t) => ({ text: t, options: { bold: true, color: P.douce, fill: { color: P.papier } } }))

  // 3. Les jalons.
  if (c.jalons.length) {
    const s = pptx.addSlide()
    titreDiapo(s, 'Les jalons')
    s.addTable(
      [entete(['Jalon', 'Date', 'Statut']), ...c.jalons.slice(0, 14).map((j) => [{ text: j.titre }, { text: j.date }, { text: j.statut }])],
      { x: 0.5, y: 1.3, w: 12.33, colW: [7.33, 2.8, 2.2], fontFace: POLICE, fontSize: 14, color: P.encre, border: { type: 'solid', pt: 0.75, color: P.filet }, rowH: 0.38 },
    )
  }

  // 4. Le détail, page par page.
  c.planning.forEach((page, i) => {
    const s = pptx.addSlide()
    titreDiapo(s, c.planning.length > 1 ? `Les tâches (${i + 1}/${c.planning.length})` : 'Les tâches')
    s.addTable(
      [
        entete(['N°', 'Tâche', 'Groupe', 'Responsable', 'Début', 'Fin', 'Avanc.']),
        ...page.map((l) => [String(l.numero), l.tache, l.groupe, l.responsable, l.debut, l.fin, l.retard ? `${l.avancement} · retard` : l.avancement]
          .map((text) => ({ text, options: { color: l.retard ? P.rouge : P.encre } }))),
      ],
      { x: 0.5, y: 1.3, w: 12.33, colW: [0.6, 3.6, 2.2, 1.9, 1.35, 1.35, 1.33], fontFace: POLICE, fontSize: 12, border: { type: 'solid', pt: 0.75, color: P.filet }, rowH: 0.36 },
    )
  })

  // 5. Ce qui demande une décision.
  const s = pptx.addSlide()
  titreDiapo(s, 'Points d’attention')
  const points = c.attention.length ? c.attention.slice(0, 10) : ['Rien à signaler : le planning tient.']
  s.addText(
    points.map((p) => ({ text: p, options: { bullet: c.attention.length > 0, breakLine: true } })),
    { x: 0.7, y: 1.4, w: 11.9, h: 5.2, fontFace: POLICE, fontSize: 18, color: P.encre, valign: 'top', paraSpaceAfter: 10 },
  )

  return (await pptx.write({ outputType: 'blob' })) as Blob
}
