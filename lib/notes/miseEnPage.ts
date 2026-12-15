/**
 * La mise en page des notes et comptes rendus d'une tâche, façon Notes de l'iPhone — le même
 * format que les notes de Bougeotte, repris tel quel. La base garde du **texte** (la colonne
 * `tasks.notes`) : l'agenda exporté et la copie le lisent sans mise en forme (`sansMarques`), et
 * ce texte porte des marques simples, celles qu'on tape déjà dans un message :
 *
 * - **une ligne** est un paragraphe, un titre (`# `), un intertitre (`## `),
 *   une puce (`- `, `• `, `* `), un numéro (`1. `, `2) `) ou une case
 *   (`- [ ] `, `- [x] `, `[] `) ; deux espaces par cran de retrait devant une
 *   liste, trois crans au plus ; une ligne vide sépare deux paragraphes ;
 * - **dans une ligne**, `**gras**`, `_italique_` (en bord de mot seulement :
 *   `mot_de_passe` reste tel quel), `++souligné++`, `~~barré~~` et
 *   `!!rouge!!`, qui se combinent ; les adresses web (`https://…`, `www.…`)
 *   deviennent des liens.
 *
 * Le champ (`components/notes/ChampNote`, `lib/notes/texteEditable`) montre tout cela en
 * l'écrivant, l'affichage (`components/notes/TexteMisEnPage`) en le lisant ; tous deux
 * passent par ce module, pour qu'une note se relise comme on l'a écrite.
 */

export type GenreListe = 'puce' | 'numero' | 'case'
export type GenreLigne = 'paragraphe' | 'titre' | 'intertitre' | GenreListe

/** Une ligne lue : son genre, son cran, sa case, et son texte (marques en ligne comprises). */
export interface LigneLue {
  bloc: GenreLigne
  /** Le cran de retrait d'une liste, de 0 à `NIVEAU_MAX`. */
  niveau: number
  coche: boolean
  texte: string
  /** Le numéro écrit d'un élément numéroté, 0 sinon. */
  numero: number
}

export interface ElementListe {
  genre: GenreListe
  niveau: number
  coche: boolean
  texte: string
  /** L'indice de la ligne dans le texte : c'est elle qu'on coche (`basculerCase`). */
  ligne: number
  numero: number
}

export type Bloc =
  | { type: 'paragraphe'; lignes: string[] }
  | { type: 'titre'; texte: string; ligne: number }
  | { type: 'intertitre'; texte: string; ligne: number }
  | { type: 'liste'; elements: ElementListe[] }

/** Trois crans de retrait au plus : au-delà, une liste ne se lit plus au téléphone. */
export const NIVEAU_MAX = 3

// Une marque seule en fin de ligne (« - », « 1. », « - [ ] », « # ») est un
// élément vide, comme en Markdown : une note enregistrée est rognée, et la
// puce vide laissée en fin de liste ne doit pas revenir en tiret.
const RE_TITRE = /^(#{1,6})(?:[ \t]+(.*))?$/
const RE_RETRAIT = /^[ \t]*/
const RE_CASE = /^(?:[-•*][ \t]+)?\[([ xX]?)\](?:[ \t]+(.*))?$/
const RE_NUMERO = /^(\d{1,3})[.)](?:[ \t]+(.*))?$/
const RE_PUCE = /^[-•*](?:[ \t]+(.*))?$/

/** Une ligne de texte, telle que la base la garde, lue. Le texte n'est pas rogné. */
export function lireLigne(brute: string): LigneLue {
  const titre = RE_TITRE.exec(brute)
  if (titre) {
    return { bloc: titre[1].length === 1 ? 'titre' : 'intertitre', niveau: 0, coche: false, texte: titre[2] ?? '', numero: 0 }
  }
  const retrait = RE_RETRAIT.exec(brute)?.[0] ?? ''
  const reste = brute.slice(retrait.length)
  const espaces = retrait.replace(/\t/g, '').length
  const tabulations = retrait.length - espaces
  const niveau = Math.min(NIVEAU_MAX, Math.floor(espaces / 2) + tabulations)
  const caseLue = RE_CASE.exec(reste)
  if (caseLue) return { bloc: 'case', niveau, coche: /x/i.test(caseLue[1]), texte: caseLue[2] ?? '', numero: 0 }
  const numero = RE_NUMERO.exec(reste)
  if (numero) return { bloc: 'numero', niveau, coche: false, texte: numero[2] ?? '', numero: Number(numero[1]) }
  const puce = RE_PUCE.exec(reste)
  if (puce) return { bloc: 'puce', niveau, coche: false, texte: puce[1] ?? '', numero: 0 }
  return { bloc: 'paragraphe', niveau: 0, coche: false, texte: brute, numero: 0 }
}

/** Le début d'une ligne, tel que la base le garde : `# `, `  - `, `2. `, `- [x] `… */
export function prefixe({ bloc, niveau, coche, numero }: Omit<LigneLue, 'texte'>): string {
  if (bloc === 'titre') return '# '
  if (bloc === 'intertitre') return '## '
  if (bloc === 'paragraphe') return ''
  const retrait = '  '.repeat(Math.max(0, Math.min(NIVEAU_MAX, niveau)))
  if (bloc === 'numero') return `${retrait}${numero > 0 ? numero : 1}. `
  if (bloc === 'case') return `${retrait}- [${coche ? 'x' : ' '}] `
  return `${retrait}- `
}

export function miseEnPage(texte: string): Bloc[] {
  const blocs: Bloc[] = []
  let paragraphe: Extract<Bloc, { type: 'paragraphe' }> | null = null
  let liste: Extract<Bloc, { type: 'liste' }> | null = null
  texte.split(/\r?\n/).forEach((brute, i) => {
    if (brute.trim() === '') {
      paragraphe = null
      liste = null
      return
    }
    const lue = lireLigne(brute)
    const net = lue.texte.trim()
    if (lue.bloc === 'titre' || lue.bloc === 'intertitre') {
      paragraphe = null
      liste = null
      if (net) blocs.push({ type: lue.bloc, texte: net, ligne: i })
      return
    }
    if (lue.bloc === 'paragraphe') {
      liste = null
      if (!paragraphe) {
        paragraphe = { type: 'paragraphe', lignes: [] }
        blocs.push(paragraphe)
      }
      paragraphe.lignes.push(net)
      return
    }
    paragraphe = null
    // Une puce vide (laissée en écrivant) ne se montre pas, sans couper la liste.
    if (!net) return
    if (!liste) {
      liste = { type: 'liste', elements: [] }
      blocs.push(liste)
    }
    liste.elements.push({ genre: lue.bloc, niveau: lue.niveau, coche: lue.coche, texte: net, ligne: i, numero: lue.numero })
  })
  return blocs
}

/** Le nombre de lignes affichées, tous blocs confondus. */
export function nombreDeLignes(blocs: Bloc[]): number {
  return blocs.reduce(
    (n, b) => n + (b.type === 'paragraphe' ? b.lignes.length : b.type === 'liste' ? b.elements.length : 1),
    0,
  )
}

/**
 * Coche ou décoche la case de la ligne `ligne` (son indice dans le texte), et
 * rien d'autre : c'est le geste fait en lisant la note. Une ligne qui n'est pas
 * une case, ou qui n'existe pas, rend le texte tel quel.
 */
export function basculerCase(texte: string, ligne: number): string {
  const lignes = texte.split(/\r?\n/)
  if (ligne < 0 || ligne >= lignes.length) return texte
  const lue = lireLigne(lignes[ligne])
  if (lue.bloc !== 'case') return texte
  lignes[ligne] = lignes[ligne].replace(/\[[ xX]?\]/, lue.coche ? '[ ]' : '[x]')
  return lignes.join('\n')
}

// ── Les styles dans une ligne ────────────────────────────────────────────────

export type NomStyle = 'gras' | 'italique' | 'souligne' | 'barre' | 'rouge'
export type Styles = Partial<Record<NomStyle, true>>

/** Un morceau d'une ligne et ses styles : ce que le champ de note affiche. */
export type Morceau = { texte: string } & Styles

export type Segment = Morceau & { lien?: string }

export const MARQUES: Record<NomStyle, string> = {
  gras: '**',
  italique: '_',
  souligne: '++',
  barre: '~~',
  rouge: '!!',
}

/** L'ordre d'écriture, du plus extérieur au plus intérieur. */
export const STYLES: NomStyle[] = ['rouge', 'gras', 'italique', 'souligne', 'barre']
/** L'ordre de lecture, à une même place : les marques longues avant `_`. */
const LECTURE: NomStyle[] = ['gras', 'souligne', 'barre', 'rouge', 'italique']

const lettre = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c)
const blanc = (c: string | undefined) => c === undefined || /\s/.test(c)

/** Une marque qui ouvre : suivie d'autre chose qu'un blanc ; `_` jamais collé à un mot avant lui. */
function ouvre(ligne: string, i: number, style: NomStyle): boolean {
  const marque = MARQUES[style]
  if (!ligne.startsWith(marque, i) || blanc(ligne[i + marque.length])) return false
  return style !== 'italique' || !lettre(ligne[i - 1])
}

/** Une marque qui ferme : précédée d'autre chose qu'un blanc ; `_` jamais collé à un mot après lui. */
function ferme(ligne: string, j: number, style: NomStyle): boolean {
  const marque = MARQUES[style]
  if (!ligne.startsWith(marque, j) || blanc(ligne[j - 1])) return false
  return style !== 'italique' || !lettre(ligne[j + marque.length])
}

const ADRESSE_ICI = /https?:\/\/[^\s<>]+|www\.[^\s<>]+/y

function pousser(sortie: Morceau[], texte: string, styles: Styles) {
  if (texte) sortie.push({ texte, ...styles })
}

/** De `debut` à `fin`, avec les styles déjà ouverts : la marque la plus à gauche l'emporte. */
function analyser(ligne: string, debut: number, fin: number, styles: Styles, sortie: Morceau[]) {
  let i = debut
  let texteDepuis = debut
  while (i < fin) {
    // Une adresse web se lit d'un bloc : ses `_` ne sont pas de l'italique.
    ADRESSE_ICI.lastIndex = i
    const adresse = ADRESSE_ICI.exec(ligne)
    if (adresse && i + adresse[0].length <= fin) {
      i += adresse[0].length
      continue
    }
    let trouve: { style: NomStyle; j: number } | null = null
    for (const style of LECTURE) {
      if (styles[style] || !ouvre(ligne, i, style)) continue
      const longueur = MARQUES[style].length
      for (let j = i + longueur + 1; j + longueur <= fin; j++) {
        if (ferme(ligne, j, style)) {
          trouve = { style, j }
          break
        }
      }
      if (trouve) break
    }
    if (!trouve) {
      i += 1
      continue
    }
    pousser(sortie, ligne.slice(texteDepuis, i), styles)
    const longueur = MARQUES[trouve.style].length
    analyser(ligne, i + longueur, trouve.j, { ...styles, [trouve.style]: true }, sortie)
    i = trouve.j + longueur
    texteDepuis = i
  }
  pousser(sortie, ligne.slice(texteDepuis, fin), styles)
}

/** Une ligne coupée à ses marques : chaque morceau avec ses styles, sans les marques. */
export function morceaux(ligne: string): Morceau[] {
  const sortie: Morceau[] = []
  analyser(ligne, 0, ligne.length, {}, sortie)
  return sortie
}

const memesStyles = (a: Styles, b: Styles) => STYLES.every((s) => Boolean(a[s]) === Boolean(b[s]))

/**
 * L'inverse : des morceaux (lus dans le champ de note) redeviennent une ligne
 * à marques. Deux morceaux du même style qui se suivent n'en font qu'un, et les
 * espaces qui bordent un style passent dehors — `** mot**` ne serait pas relu.
 * Un style fait d'espaces reste du texte. L'italique collé à un mot (une
 * partie de mot seulement) ne se relirait pas : il se perd, plutôt que de
 * laisser des `_` dans la note.
 */
export function ecrireLigne(liste: Morceau[]): string {
  const fusionnes: Morceau[] = []
  for (const m of liste) {
    if (m.texte === '') continue
    const dernier = fusionnes.at(-1)
    if (dernier && memesStyles(dernier, m)) dernier.texte += m.texte
    else fusionnes.push({ ...m })
  }
  const decouper = (texte: string) => /^(\s*)([\s\S]*?)(\s*)$/.exec(texte) ?? ['', '', texte, '']
  const ecrire = (m: Morceau, sauf?: NomStyle) => {
    const [, avant, coeur, apres] = decouper(m.texte)
    const actifs = STYLES.filter((s) => m[s] && s !== sauf)
    if (!coeur || actifs.length === 0) return m.texte
    const ouvrir = actifs.map((s) => MARQUES[s]).join('')
    const fermer = [...actifs].reverse().map((s) => MARQUES[s]).join('')
    return `${avant}${ouvrir}${coeur}${fermer}${apres}`
  }
  const sorties = fusionnes.map((m) => ecrire(m))
  fusionnes.forEach((m, i) => {
    if (STYLES.find((s) => m[s]) !== 'italique') return
    const [, avant, coeur, apres] = decouper(m.texte)
    if (!coeur) return
    const gauche = avant ? undefined : sorties[i - 1]?.at(-1)
    const droite = apres ? undefined : sorties[i + 1]?.[0]
    if (lettre(gauche) || lettre(droite)) sorties[i] = ecrire(m, 'italique')
  })
  return sorties.join('')
}

const ADRESSE = /(https?:\/\/[^\s<>]+|www\.[^\s<>]+)/gi
const FIN_A_RETIRER = /[.,;:!?»"'’]$/

/** Rogne la ponctuation qui suit une adresse, mais garde une parenthèse qui lui appartient. */
function rogner(adresse: string): string {
  let a = adresse
  for (;;) {
    if (FIN_A_RETIRER.test(a)) a = a.slice(0, -1)
    else if (a.endsWith(')') && (a.match(/\(/g)?.length ?? 0) < (a.match(/\)/g)?.length ?? 0)) a = a.slice(0, -1)
    else return a
  }
}

/** Les liens d'un morceau de texte, qui gardent ses styles. */
function liens(morceau: Morceau): Segment[] {
  const { texte, ...styles } = morceau
  const resultat: Segment[] = []
  let reste = 0
  for (const m of texte.matchAll(ADRESSE)) {
    const adresse = rogner(m[0])
    const debut = m.index ?? 0
    if (debut > reste) resultat.push({ texte: texte.slice(reste, debut), ...styles })
    resultat.push({
      texte: adresse,
      lien: /^https?:\/\//i.test(adresse) ? adresse : `https://${adresse}`,
      ...styles,
    })
    reste = debut + adresse.length
  }
  if (reste < texte.length) resultat.push({ texte: texte.slice(reste), ...styles })
  return resultat
}

/** Une ligne en morceaux de texte, de liens et de styles. */
export function segments(ligne: string): Segment[] {
  return morceaux(ligne).flatMap(liens)
}

/**
 * Le texte sans les marques des styles ni des titres : pour le PDF, dont la
 * police ne mêle pas les graisses dans une ligne, et partout où la mise en
 * forme ne se dessine pas — une notification, un texte copié, une recherche.
 * Les listes gardent leur début (« - », « 1. », « - [ ] ») : collées ailleurs,
 * elles se lisent encore comme des listes. Vaut pour plusieurs lignes.
 */
export function sansMarques(texte: string): string {
  return texte
    .split('\n')
    .map((ligne) => {
      const titre = RE_TITRE.exec(ligne)
      return morceaux(titre ? (titre[2] ?? '') : ligne)
        .map((m) => m.texte)
        .join('')
    })
    .join('\n')
}
