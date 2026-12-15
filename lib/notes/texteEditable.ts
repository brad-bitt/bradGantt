import { NIVEAU_MAX, STYLES, ecrireLigne, lireLigne, morceaux, prefixe } from './miseEnPage'
import type { GenreLigne, Morceau, NomStyle, Styles } from './miseEnPage'

/**
 * Le texte d'un champ éditable (`contenteditable`, `ChampNote`), et l'inverse.
 *
 * La base garde la note en texte à marques (`miseEnPage.ts`) : des lignes,
 * `- ` pour une puce, `**…**` pour le gras… Le champ, lui, montre tout cela
 * tel quel — c'est tout l'intérêt —, et le navigateur y écrit à sa façon :
 * Chrome et Safari une `<div>` par ligne, Firefox des `<br>`, le gras en `<b>`,
 * parfois en `font-weight`, la couleur en `<font color>` ou en `style` ; un
 * `<br>` en fin de bloc n'est qu'une cale. `lireTexte` lit toutes ces formes,
 * `remplir` écrit la sienne, que `lireTexte` relit à l'identique.
 *
 * **Une ligne est une `<div>`** qui porte sa forme en attributs : `data-bloc`
 * (`titre`, `intertitre`, `puce`, `numero`, `case`), `data-niveau` (le cran),
 * `data-coche` et `data-numero` (le numéro affiché, recompté par
 * `renumeroter`). Le CSS dessine la puce, le numéro et la case devant la
 * ligne : ce ne sont jamais du texte, le curseur n'y tombe pas. Le navigateur
 * recopie ces attributs sur la ligne qu'il crée au retour à la ligne — c'est
 * ce qui fait continuer une liste.
 */

export interface Forme {
  bloc: GenreLigne
  niveau: number
  coche: boolean
}

export const PARAGRAPHE: Forme = { bloc: 'paragraphe', niveau: 0, coche: false }

export const estListe = (bloc: GenreLigne) => bloc === 'puce' || bloc === 'numero' || bloc === 'case'

const BLOCS = new Set([
  'DIV',
  'P',
  'LI',
  'UL',
  'OL',
  'BLOCKQUOTE',
  'PRE',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'TABLE',
  'TR',
])

/** La forme qu'un élément porte lui-même ; `null` : celle de la ligne qui le contient. */
function formePropre(element: HTMLElement): Forme | null {
  const bloc = element.getAttribute('data-bloc')
  if (bloc === 'titre' || bloc === 'intertitre') return { bloc, niveau: 0, coche: false }
  if (bloc === 'puce' || bloc === 'numero' || bloc === 'case') {
    const niveau = Math.min(NIVEAU_MAX, Math.max(0, Number(element.getAttribute('data-niveau')) || 0))
    return { bloc, niveau, coche: bloc === 'case' && element.hasAttribute('data-coche') }
  }
  // Ce qu'un autre a pu écrire là : une liste ou un titre de page web.
  if (element.tagName === 'LI') return { bloc: 'puce', niveau: 0, coche: false }
  if (element.tagName === 'H1') return { bloc: 'titre', niveau: 0, coche: false }
  if (/^H[2-6]$/.test(element.tagName)) return { bloc: 'intertitre', niveau: 0, coche: false }
  return null
}

/** La forme d'une ligne du champ. */
export function formeDe(ligne: HTMLElement): Forme {
  return formePropre(ligne) ?? PARAGRAPHE
}

/** Pose la forme d'une ligne en attributs ; un paragraphe n'en porte aucun. */
export function poserForme(ligne: HTMLElement, forme: Forme): void {
  if (forme.bloc === 'paragraphe') {
    for (const a of ['data-bloc', 'data-niveau', 'data-coche', 'data-numero']) ligne.removeAttribute(a)
    return
  }
  ligne.setAttribute('data-bloc', forme.bloc)
  const liste = estListe(forme.bloc)
  const niveau = Math.min(NIVEAU_MAX, Math.max(0, forme.niveau))
  if (liste && niveau > 0) ligne.setAttribute('data-niveau', String(niveau))
  else ligne.removeAttribute('data-niveau')
  if (forme.bloc === 'case' && forme.coche) ligne.setAttribute('data-coche', '')
  else ligne.removeAttribute('data-coche')
  if (forme.bloc !== 'numero') ligne.removeAttribute('data-numero')
}

/**
 * Les numéros d'une suite de lignes : une liste numérotée compte par cran, à
 * partir du numéro écrit sur son premier élément (1 sinon) ; une ligne hors
 * liste coupe toutes les suites, une puce ou une case celle de son cran.
 */
function numeros(lignes: { forme: Forme | null; numero: number }[]): number[] {
  const compteurs: (number | null)[] = []
  return lignes.map(({ forme, numero }) => {
    if (!forme || !estListe(forme.bloc)) {
      compteurs.length = 0
      return 0
    }
    while (compteurs.length < forme.niveau + 1) compteurs.push(null)
    compteurs.length = forme.niveau + 1
    if (forme.bloc !== 'numero') {
      compteurs[forme.niveau] = null
      return 0
    }
    const precedent = compteurs[forme.niveau]
    const n = precedent !== null ? precedent + 1 : numero > 0 ? numero : 1
    compteurs[forme.niveau] = n
    return n
  })
}

/** Recompte les numéros affichés des lignes du champ (`data-numero`). */
export function renumeroter(racine: HTMLElement): void {
  const lignes = Array.from(racine.children) as HTMLElement[]
  const n = numeros(lignes.map((l) => ({ forme: formePropre(l), numero: Number(l.getAttribute('data-numero')) || 0 })))
  lignes.forEach((l, i) => {
    if (n[i] > 0) l.setAttribute('data-numero', String(n[i]))
    else l.removeAttribute('data-numero')
  })
}

// ── Les styles ─────────────────────────────────────────────────────────────

/** Une couleur en « r,g,b », qu'elle soit écrite en hexadécimal ou en fonction. */
function composantes(couleur: string): string | null {
  const c = couleur.trim().toLowerCase()
  const court = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(c)
  if (court) return court.slice(1, 4).map((h) => parseInt(h + h, 16)).join(',')
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})(?:[0-9a-f]{2})?$/.exec(c)
  if (long) return long.slice(1, 4).map((h) => parseInt(h, 16)).join(',')
  const fonction = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(c)
  if (fonction) return fonction.slice(1, 4).map(Number).join(',')
  return null
}

/** Deux couleurs identiques, quelle que soit leur écriture. */
export function memeCouleur(a: string, b: string): boolean {
  const x = composantes(a)
  return x !== null && x === composantes(b)
}

/**
 * Les styles d'un élément, ceux de son parent compris : sa balise, puis son
 * style, qui l'emporte (`<b style="font-weight: normal">` n'est pas gras).
 * Le rouge est une couleur autre que celle du texte (`couleurTexte`) : remettre
 * la couleur du texte, c'est retirer le rouge.
 */
function stylesDe(element: HTMLElement, parent: Styles, couleurTexte?: string): Styles {
  const s: Styles = { ...parent }
  const poser = (nom: NomStyle, oui: boolean) => {
    if (oui) s[nom] = true
    else delete s[nom]
  }
  const balise = element.tagName
  if (balise === 'B' || balise === 'STRONG') s.gras = true
  if (balise === 'I' || balise === 'EM') s.italique = true
  if (balise === 'U' || balise === 'INS') s.souligne = true
  if (balise === 'S' || balise === 'STRIKE' || balise === 'DEL') s.barre = true
  if (element.hasAttribute('data-rouge')) s.rouge = true

  const style = element.style
  if (style) {
    const graisse = style.fontWeight
    if (graisse === 'bold' || graisse === 'bolder') s.gras = true
    else if (graisse === 'normal' || graisse === 'lighter') delete s.gras
    else if (graisse && !Number.isNaN(Number(graisse))) poser('gras', Number(graisse) >= 600)
    const pente = style.fontStyle
    if (pente === 'italic' || pente === 'oblique') s.italique = true
    else if (pente === 'normal') delete s.italique
    const trait = style.getPropertyValue('text-decoration-line') || style.getPropertyValue('text-decoration')
    if (trait.includes('none')) {
      delete s.souligne
      delete s.barre
    } else {
      if (trait.includes('underline')) s.souligne = true
      if (trait.includes('line-through')) s.barre = true
    }
  }
  const couleur = (balise === 'FONT' ? element.getAttribute('color') : null) || style?.color || ''
  if (couleur) {
    if (/^(inherit|initial|unset|currentcolor)$/i.test(couleur.trim())) delete s.rouge
    else poser('rouge', !(couleurTexte && memeCouleur(couleur, couleurTexte)))
  }
  return s
}

const propre = (texte: string) => texte.replace(/ /g, ' ').replace(/[​﻿\r]/g, '')

export interface OptionsLecture {
  /** La couleur du texte du champ : une couleur égale n'est pas du rouge. */
  couleurTexte?: string
}

interface LigneDom {
  morceaux: Morceau[]
  forme: Forme | null
  numero: number
}

export function lireTexte(racine: HTMLElement, { couleurTexte }: OptionsLecture = {}): string {
  /** La forme de la ligne en cours de visite, héritée par les lignes qu'elle contient. */
  let enCours: { forme: Forme; numero: number } | null = null
  const nouvelle = (): LigneDom => ({ morceaux: [], forme: enCours?.forme ?? null, numero: enCours?.numero ?? 0 })
  const lignes: LigneDom[] = [nouvelle()]
  const courante = () => lignes[lignes.length - 1]
  const aLaLigne = () => lignes.push(nouvelle())
  // Un bloc commence et finit sur sa propre ligne, sans en créer de vide.
  const finirLaLigne = () => {
    if (courante().morceaux.length > 0) aLaLigne()
  }

  const visiter = (noeud: Node, styles: Styles) => {
    if (noeud.nodeType === Node.TEXT_NODE) {
      propre(noeud.nodeValue ?? '')
        .split('\n')
        .forEach((morceau, i) => {
          if (i > 0) aLaLigne()
          if (morceau) courante().morceaux.push({ texte: morceau, ...styles })
        })
      return
    }
    if (noeud.nodeType !== Node.ELEMENT_NODE) return
    const element = noeud as HTMLElement
    if (element.tagName === 'BR') {
      aLaLigne()
      return
    }
    const bloc = BLOCS.has(element.tagName)
    const avant = enCours
    if (bloc) {
      finirLaLigne()
      const forme = formePropre(element)
      if (forme) {
        enCours = { forme, numero: Number(element.getAttribute('data-numero')) || 0 }
        courante().forme = enCours.forme
        courante().numero = enCours.numero
      }
    }
    const sesStyles = stylesDe(element, styles, couleurTexte)
    for (const enfant of Array.from(element.childNodes)) visiter(enfant, sesStyles)
    if (bloc) {
      enCours = avant
      finirLaLigne()
      // La ligne qui suit le bloc reprend la forme d'autour.
      if (courante().morceaux.length === 0) {
        courante().forme = enCours?.forme ?? null
        courante().numero = enCours?.numero ?? 0
      }
    }
  }

  for (const enfant of Array.from(racine.childNodes)) visiter(enfant, {})
  // La dernière ligne vide n'est que la cale du dernier bloc ou du dernier `<br>`.
  if (lignes.length > 1 && courante().morceaux.length === 0) lignes.pop()
  const n = numeros(lignes)
  return lignes
    .map((l, i) => {
      const contenu = ecrireLigne(l.morceaux)
      if (!l.forme || l.forme.bloc === 'paragraphe') return contenu
      const debut = prefixe({ ...l.forme, numero: n[i] })
      // Un élément vide garde sa marque, sans l'espace qui attendait le texte.
      return contenu ? debut + contenu : debut.trimEnd()
    })
    .join('\n')
}

/** Les nœuds d'une ligne (sans sa marque) : ses morceaux dans leurs balises. */
export function noeudsDeLigne(doc: Document, texte: string): Node[] {
  return morceaux(texte).map((m) => {
    let noeud: Node = doc.createTextNode(m.texte)
    const envelopper = (balise: string) => {
      const e = doc.createElement(balise)
      e.append(noeud)
      noeud = e
    }
    if (m.barre) envelopper('s')
    if (m.souligne) envelopper('u')
    if (m.italique) envelopper('i')
    if (m.gras) envelopper('b')
    if (m.rouge) {
      envelopper('span')
      ;(noeud as HTMLElement).setAttribute('data-rouge', '')
    }
    return noeud
  })
}

/** Une ligne de texte à marques devenue une ligne du champ. */
export function creerLigne(doc: Document, brute: string): HTMLDivElement {
  const div = doc.createElement('div')
  const lue = lireLigne(brute)
  poserForme(div, lue)
  if (lue.bloc === 'numero') div.setAttribute('data-numero', String(lue.numero || 1))
  const noeuds = noeudsDeLigne(doc, lue.bloc === 'paragraphe' ? brute : lue.texte)
  if (noeuds.length === 0) div.append(doc.createElement('br'))
  else div.append(...noeuds)
  return div
}

/** Écrit le texte dans le champ : une ligne par `<div>`, jamais de HTML interprété. */
export function remplir(racine: HTMLElement, texte: string): void {
  racine.replaceChildren()
  if (texte === '') return
  const doc = racine.ownerDocument
  for (const ligne of texte.split(/\r?\n/)) racine.append(creerLigne(doc, ligne))
  renumeroter(racine)
}

// ── Les lignes et le curseur ───────────────────────────────────────────────

/**
 * Range dans des `<div>` ce que le navigateur a laissé à la racine — la
 * première ligne tapée dans un champ vide, les `<br>` de Firefox — pour que
 * chaque ligne puisse porter sa forme. Les nœuds sont déplacés, pas recréés,
 * et le choix est rendu là où il était : un nœud déplacé ne garde pas le
 * curseur (le DOM le remet sur l'ancien parent).
 */
export function normaliser(racine: HTMLElement): void {
  const doc = racine.ownerDocument
  const selection = doc.getSelection()
  const avant = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null
  /** Un bord du choix, en nœud et décalage qui survivent au déplacement. */
  const bord = (noeud: Node, decalage: number) =>
    noeud === racine ? { repere: racine.childNodes[decalage] ?? null, noeud: null, decalage: 0 } : { repere: null, noeud, decalage }
  const garde =
    avant && racine.contains(avant.startContainer) && racine.contains(avant.endContainer)
      ? [bord(avant.startContainer, avant.startOffset), bord(avant.endContainer, avant.endOffset)]
      : null

  let enAttente: Node[] = []
  let derniere: HTMLElement | null = null
  const ranger = (devant: Node | null, vide: boolean) => {
    if (enAttente.length === 0 && !vide) return
    const div = doc.createElement('div')
    racine.insertBefore(div, devant)
    if (enAttente.length === 0) div.append(doc.createElement('br'))
    else div.append(...enAttente)
    enAttente = []
    derniere = div
  }
  for (const noeud of Array.from(racine.childNodes)) {
    if (noeud.nodeType === Node.ELEMENT_NODE && BLOCS.has((noeud as HTMLElement).tagName)) {
      ranger(noeud, false)
    } else if (noeud.nodeName === 'BR') {
      ranger(noeud, true)
      noeud.remove()
    } else if (noeud.nodeType === Node.TEXT_NODE && (noeud.nodeValue ?? '') === '') {
      noeud.remove()
    } else {
      enAttente.push(noeud)
    }
  }
  ranger(null, false)
  if (!garde || !derniere || !selection) return

  const rendre = (b: (typeof garde)[number]): [Node, number] => {
    if (b.noeud && racine.contains(b.noeud)) return [b.noeud, b.decalage]
    const repere = b.repere && racine.contains(b.repere) ? b.repere : null
    if (repere?.parentNode) return [repere.parentNode, Array.prototype.indexOf.call(repere.parentNode.childNodes, repere)]
    const fin = racine.lastChild ?? racine
    return [fin, fin === racine ? 0 : fin.childNodes.length]
  }
  const plage = doc.createRange()
  plage.setStart(...rendre(garde[0]))
  plage.setEnd(...rendre(garde[1]))
  selection.removeAllRanges()
  selection.addRange(plage)
}

/** La ligne (enfant direct du champ) qui contient `noeud`. */
export function ligneDe(racine: HTMLElement, noeud: Node | null): HTMLElement | null {
  let n = noeud
  while (n && n.parentNode !== racine) n = n.parentNode
  return n && n.nodeType === Node.ELEMENT_NODE ? (n as HTMLElement) : null
}

/** Les lignes que touche le choix ; sans choix, celle du curseur. */
export function lignesDuChoix(racine: HTMLElement, plage: Range): HTMLElement[] {
  const touchees = (Array.from(racine.children) as HTMLElement[]).filter((l) => plage.intersectsNode(l))
  if (touchees.length > 0) return touchees
  const ici = ligneDe(racine, plage.startContainer) ?? (racine.children[plage.startOffset] as HTMLElement | undefined)
  return ici ? [ici] : []
}

/** Le texte de la ligne, de son début au curseur. */
export function texteAvant(ligne: HTMLElement, plage: Range): string {
  const avant = ligne.ownerDocument.createRange()
  avant.setStart(ligne, 0)
  avant.setEnd(plage.startContainer, plage.startOffset)
  return propre(avant.toString())
}

/**
 * Un retour resté dans la ligne — un « \n » tapé dans le texte, ou le `<br>`
 * d'un Maj-Entrée — juste avant le curseur : la ligne est coupée là en deux
 * lignes de même forme, et le curseur passe au début de la seconde. Une ligne
 * gardée ne peut pas porter deux lignes, autant les voir comme on les relira.
 * Rend la ligne neuve, ou `null` s'il n'y avait rien à couper.
 */
export function couperAuRetour(ligne: HTMLElement, plage: Range): HTMLElement | null {
  const doc = ligne.ownerDocument
  const { startContainer: noeud, startOffset: decalage } = plage
  const coupe = doc.createRange()
  if (noeud.nodeType === Node.TEXT_NODE && (noeud.nodeValue ?? '')[decalage - 1] === '\n') {
    coupe.setStart(noeud, decalage - 1)
    coupe.setEnd(noeud, decalage)
  } else {
    const precedent = noeud.nodeType === Node.ELEMENT_NODE ? noeud.childNodes[decalage - 1] : null
    if (precedent?.nodeName !== 'BR') return null
    coupe.selectNode(precedent)
  }
  if (!ligne.contains(coupe.startContainer)) return null
  coupe.deleteContents()
  const suite = doc.createRange()
  suite.setStart(coupe.startContainer, coupe.startOffset)
  suite.setEnd(ligne, ligne.childNodes.length)
  const contenu = suite.extractContents()
  const neuve = ligne.cloneNode(false) as HTMLElement
  neuve.append(contenu)
  for (const l of [ligne, neuve]) if (!propre(l.textContent ?? '') && !l.querySelector('br')) l.append(doc.createElement('br'))
  ligne.after(neuve)
  const curseur = doc.createRange()
  curseur.setStart(neuve, 0)
  doc.getSelection()?.removeAllRanges()
  doc.getSelection()?.addRange(curseur)
  return neuve
}

/** Rien n'est écrit entre le début de la ligne et le curseur. */
export function auDebutDeLigne(ligne: HTMLElement, plage: Range): boolean {
  return texteAvant(ligne, plage) === ''
}

/** Une ligne vide (une cale `<br>` au plus). */
export function ligneVide(ligne: HTMLElement): boolean {
  return propre(ligne.textContent ?? '') === ''
}

/**
 * Le début de ligne tapé est-il une marque, suivie de l'espace qui la
 * déclenche (« - », « 1. », « [] », « # »…) ? C'est le geste des éditeurs de
 * notes : la marque devient une vraie puce, et disparaît du texte.
 */
export function raccourciDeLigne(debut: string): { forme: Forme; numero: number } | null {
  if (!/[ \t]$/.test(debut)) return null
  const lue = lireLigne(debut)
  if (lue.bloc === 'paragraphe' || lue.texte.trim() !== '') return null
  return { forme: { bloc: lue.bloc, niveau: lue.niveau, coche: lue.coche }, numero: lue.numero }
}

/** Les styles d'un nœud du champ, de la racine jusqu'à lui. */
function stylesDuNoeud(noeud: Node, racine: HTMLElement, couleurTexte?: string): Styles {
  let element = noeud.nodeType === Node.ELEMENT_NODE ? (noeud as HTMLElement) : noeud.parentElement
  const chaine: HTMLElement[] = []
  for (; element && element !== racine && racine.contains(element); element = element.parentElement) chaine.push(element)
  return chaine.reduceRight<Styles>((s, e) => stylesDe(e, s, couleurTexte), {})
}

/**
 * Les styles que porte tout le texte choisi, ou, sans choix, le texte où est
 * le curseur. C'est l'état des boutons quand le navigateur ne le donne pas
 * (`queryCommandState`).
 */
export function stylesDuChoix(racine: HTMLElement, plage: Range, couleurTexte?: string): Styles {
  const ancetre = plage.commonAncestorContainer
  const textes: Node[] = []
  if (ancetre.nodeType === Node.TEXT_NODE) textes.push(ancetre)
  else {
    const marcheur = racine.ownerDocument.createTreeWalker(ancetre, NodeFilter.SHOW_TEXT)
    for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
      if ((n.nodeValue ?? '').trim() && plage.intersectsNode(n)) textes.push(n)
    }
  }
  const cibles = plage.collapsed || textes.length === 0 ? [plage.startContainer] : textes
  const parNoeud = cibles.map((n) => stylesDuNoeud(n, racine, couleurTexte))
  const communs: Styles = {}
  for (const nom of STYLES) if (parNoeud.every((s) => s[nom])) communs[nom] = true
  return communs
}
