'use client'
import { useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ClipboardEvent, FocusEvent, FormEvent, KeyboardEvent, MouseEvent, ReactNode, Ref } from 'react'
import { NIVEAU_MAX, lireLigne } from '@/lib/notes/miseEnPage'
import type { GenreLigne, GenreListe, NomStyle, Styles } from '@/lib/notes/miseEnPage'
import {
  PARAGRAPHE,
  auDebutDeLigne,
  creerLigne,
  couperAuRetour,
  estListe,
  formeDe,
  ligneDe,
  ligneVide,
  lignesDuChoix,
  lireTexte,
  noeudsDeLigne,
  normaliser,
  poserForme,
  raccourciDeLigne,
  remplir,
  renumeroter,
  stylesDuChoix,
  texteAvant,
} from '@/lib/notes/texteEditable'
import type { Forme } from '@/lib/notes/texteEditable'
import styles from './ChampNote.module.css'
import { IconeNote, type NomIcone } from './IconeNote'

/** Ce qu'un écran peut demander au champ : le focus, curseur en fin de texte. */
export interface ChampNoteHandle {
  focus: () => void
}

interface Props {
  /** Le texte, tel que la base le garde : des lignes à marques (`miseEnPage`). */
  valeur: string
  onChange: (texte: string) => void
  /** Le nom lu au lecteur d'écran, quand aucune étiquette visible ne le porte. */
  etiquette?: string
  /** L'`id` de l'étiquette visible. */
  etiquettePar?: string
  id?: string
  /** Le texte d'exemple, gris, tant que le champ est vide. */
  exemple?: string
  maxLength: number
  /** La hauteur de départ, en lignes ; le champ grandit avec son texte. */
  lignes?: number
  /** Prend le focus en arrivant, curseur en fin de texte (« Modifier le texte »). */
  focusAuMontage?: boolean
  ref?: Ref<ChampNoteHandle>
}

/** Les mises en forme du navigateur (⌘B, menu « Format » de l'iPhone) qui se gardent dans une note. */
const FORMATS_PERMIS = new Set([
  'formatBold',
  'formatItalic',
  'formatUnderline',
  'formatStrikeThrough',
  'formatFontColor',
  'formatRemove',
])

const COMMANDES: Record<Exclude<NomStyle, 'rouge'>, string> = {
  gras: 'bold',
  italique: 'italic',
  souligne: 'underline',
  barre: 'strikeThrough',
}

const contient = (racine: HTMLElement, noeud: Node | null) => noeud !== null && racine.contains(noeud)

/** Le choix en cours, s'il est dans le champ. */
function plageDans(racine: HTMLElement): Range | null {
  const selection = racine.ownerDocument.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const plage = selection.getRangeAt(0)
  return contient(racine, plage.startContainer) && contient(racine, plage.endContainer) ? plage : null
}

function poser(racine: HTMLElement, plage: Range) {
  const selection = racine.ownerDocument.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(plage)
}

/** Le curseur posé au début d'un nœud (ou à `decalage` dedans). */
function curseurDans(racine: HTMLElement, noeud: Node, decalage = 0) {
  const plage = racine.ownerDocument.createRange()
  plage.setStart(noeud, decalage)
  plage.collapse(true)
  poser(racine, plage)
}

/** Le curseur en fin de texte — dans la dernière ligne, pas après elle. */
function curseurALaFin(racine: HTMLElement) {
  let noeud: Node = racine
  while (noeud.lastChild && noeud.lastChild.nodeName !== 'BR') noeud = noeud.lastChild
  if (noeud.nodeType === Node.TEXT_NODE) curseurDans(racine, noeud, noeud.nodeValue?.length ?? 0)
  else curseurDans(racine, noeud, noeud.lastChild ? noeud.childNodes.length - 1 : 0)
}

const execute = (doc: Document, commande: string, valeur?: string): boolean =>
  typeof doc.execCommand === 'function' && doc.execCommand(commande, false, valeur)

/**
 * La barre se montre quand on écrit, et attend la fin du geste qui fait
 * quitter le champ pour se ranger. Rangée tout de suite (`:focus-within`),
 * elle faisait remonter d'autant ce qui est dessous entre l'appui et le
 * relâcher : le clic sur « Ajouter la note », « Enregistrer » ou une case
 * tombait à côté, sans rien faire.
 */
function useBarreEnEcrivant() {
  const [visible, setVisible] = useState(false)
  const enfonce = useRef(false)
  const minuterie = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    const bas = () => (enfonce.current = true)
    const haut = () => (enfonce.current = false)
    document.addEventListener('pointerdown', bas, true)
    document.addEventListener('pointerup', haut, true)
    document.addEventListener('pointercancel', haut, true)
    return () => {
      document.removeEventListener('pointerdown', bas, true)
      document.removeEventListener('pointerup', haut, true)
      document.removeEventListener('pointercancel', haut, true)
      clearTimeout(minuterie.current)
    }
  }, [])
  const surFocus = () => {
    clearTimeout(minuterie.current)
    setVisible(true)
  }
  const surSortie = (e: FocusEvent<HTMLElement>) => {
    const ici = e.currentTarget
    if (ici.contains(e.relatedTarget as Node | null)) return
    clearTimeout(minuterie.current)
    // Le clic part au relâcher (et, au doigt, un peu après) : on attend.
    const ranger = () => {
      if (enfonce.current) {
        minuterie.current = setTimeout(ranger, DELAI_BARRE_MS)
        return
      }
      if (!ici.contains(ici.ownerDocument.activeElement)) setVisible(false)
    }
    minuterie.current = setTimeout(ranger, DELAI_BARRE_MS)
  }
  return { visible, surFocus, surSortie }
}

/** Le temps laissé au clic qui a fait quitter le champ, avant de ranger la barre. */
const DELAI_BARRE_MS = 300

/**
 * Écrit `texte` au curseur comme une frappe. Par le navigateur d'abord : il
 * garde le geste dans son historique (⌘Z), et l'`input` qui suit fait le
 * reste — rend vrai. Sinon (jsdom), à la main, en retirant la cale d'une ligne
 * vide — rend faux : à l'appelant de remonter le texte.
 */
function inserer(racine: HTMLElement, texte: string): boolean {
  const doc = racine.ownerDocument
  if (execute(doc, 'insertText', texte)) return true
  const plage = plageDans(racine)
  if (!plage) return false
  plage.deleteContents()
  const ligne = ligneDe(racine, plage.startContainer)
  if (ligne && ligneVide(ligne)) {
    ligne.replaceChildren()
    plage.setStart(ligne, 0)
    plage.collapse(true)
  }
  const { startContainer: noeud, startOffset: decalage } = plage
  if (noeud.nodeType === Node.TEXT_NODE) {
    ;(noeud as Text).insertData(decalage, texte)
    curseurDans(racine, noeud, decalage + texte.length)
  } else {
    const neuf = doc.createTextNode(texte)
    plage.insertNode(neuf)
    curseurDans(racine, neuf, texte.length)
  }
  return false
}

/** La couleur du texte du champ : le rouge s'en distingue, et la remettre retire le rouge. */
const couleurTexte = (racine: HTMLElement) => racine.ownerDocument.defaultView?.getComputedStyle(racine).color ?? ''
/** Le rouge des alertes, lu dans les tokens (il change avec le thème). */
const couleurRouge = (racine: HTMLElement) =>
  racine.ownerDocument.defaultView?.getComputedStyle(racine).getPropertyValue('--color-danger').trim() ?? ''

/**
 * Les styles là où l'on est. Le navigateur sait ceux qui attendent la frappe
 * (« Gras » touché, puis écrire) ; le rouge et, à défaut, le reste se lisent
 * dans le texte.
 */
function stylesIci(racine: HTMLElement): Styles {
  const plage = plageDans(racine)
  const lus = plage ? stylesDuChoix(racine, plage, couleurTexte(racine)) : {}
  const doc = racine.ownerDocument
  if (typeof doc.queryCommandState === 'function') {
    try {
      for (const [nom, commande] of Object.entries(COMMANDES) as [NomStyle, string][]) {
        if (doc.queryCommandState(commande)) lus[nom] = true
        else delete lus[nom]
      }
    } catch {
      // Firefox lève hors d'une zone éditable : on garde le texte lu.
    }
  }
  return lus
}

interface EtatLignes {
  /** La forme commune des lignes choisies, `null` si elles diffèrent. */
  bloc: GenreLigne | null
  plus: boolean
  moins: boolean
}

const AUCUNE: EtatLignes = { bloc: null, plus: false, moins: false }

function etatLignes(racine: HTMLElement): EtatLignes {
  const plage = plageDans(racine)
  if (!plage) return AUCUNE
  const formes = lignesDuChoix(racine, plage).map(formeDe)
  if (formes.length === 0) return { ...AUCUNE, bloc: 'paragraphe' }
  return {
    bloc: formes.every((f) => f.bloc === formes[0].bloc) ? formes[0].bloc : null,
    plus: formes.some((f) => estListe(f.bloc) && f.niveau < NIVEAU_MAX),
    moins: formes.some((f) => estListe(f.bloc) && f.niveau > 0),
  }
}

/** Un bouton de la barre : il ne prend jamais le focus, le clavier reste ouvert. */
function Outil({
  etiquette,
  icone,
  enClair = false,
  presse,
  inactif,
  deplie,
  controle,
  onAgir,
  children,
}: {
  etiquette: string
  icone?: NomIcone
  /** Le bouton dit son nom en mots (« Titre ») : pas d'`aria-label`, qui le doublerait. */
  enClair?: boolean
  presse?: boolean
  inactif?: boolean
  deplie?: boolean
  controle?: string
  onAgir: () => void
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      className={enClair ? `${styles.outil} ${styles.outilTexte}` : styles.outil}
      aria-label={enClair ? undefined : etiquette}
      aria-pressed={presse}
      aria-expanded={deplie}
      aria-controls={controle}
      aria-disabled={inactif || undefined}
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        if (!inactif) onAgir()
      }}
    >
      {icone ? <IconeNote nom={icone} /> : children}
    </button>
  )
}

/**
 * Le champ d'une note, façon Notes de l'iPhone : on y écrit des titres, des
 * listes à puces, numérotées ou à cocher, en retrait ou non, et du gras, de
 * l'italique, du souligné, du barré, du rouge — tout se voit en l'écrivant.
 *
 * La barre, visible quand on écrit, porte « Aa » (les styles : titre,
 * intertitre, texte ; gras, italique, souligné, barré, rouge), les trois
 * listes et le retrait. Les gestes sont ceux de tous les éditeurs : taper
 * « - », « 1. », « [] » ou « # » puis une espace en début de ligne la
 * transforme ; le retour à la ligne continue une liste, et sort d'un cran puis
 * de la liste sur un élément vide ; effacer en début de ligne retire un cran,
 * puis la puce ; Tab et Maj-Tab décalent ; ⌘B, ⌘I, ⌘U et le menu « Format »
 * de l'iPhone marchent ; toucher une case la coche (⌘-Entrée au clavier).
 *
 * La base garde du texte à marques (`miseEnPage.ts`), relu par `lireTexte` à
 * chaque saisie ; le champ n'est réécrit (`remplir`) que si le parent change
 * le texte de lui-même (vidé après l'envoi), sans quoi le curseur sauterait.
 * Une ligne est une `<div>` qui porte sa forme en attributs ; la puce, le
 * numéro et la case sont dessinés par le CSS. Les styles passent par
 * `execCommand`, le seul moyen sans bibliothèque d'édition (budget du bundle) :
 * le choix comme « toucher puis écrire » marchent, et l'annulation du
 * navigateur aussi. Un collage arrive en texte, ses listes reconnues.
 *
 * Repris des notes de Bougeotte : même format, mêmes gestes. Il ne sert qu'à la fenêtre d'une
 * tâche, chargée à l'ouverture : il ne pèse pas sur l'arrivée dans un projet.
 */
export function ChampNote({
  valeur,
  onChange,
  etiquette,
  etiquettePar,
  id,
  exemple,
  maxLength,
  lignes = 3,
  focusAuMontage = false,
  ref,
}: Props) {
  const saisie = useRef<HTMLDivElement>(null)
  /** Le dernier texte remonté : celui-là, le champ l'affiche déjà. */
  const emis = useRef<string | null>(null)
  /** Le dernier choix fait dans le champ, rendu si la barre est touchée depuis ailleurs. */
  const dernierePlage = useRef<Range | null>(null)
  const [actifs, setActifs] = useState<Styles>({})
  const [etat, setEtat] = useState<EtatLignes>(AUCUNE)
  const [formats, setFormats] = useState(false)
  const idFormats = useId()
  const barre = useBarreEnEcrivant()

  useLayoutEffect(() => {
    const racine = saisie.current
    if (!racine || valeur === emis.current) return
    remplir(racine, valeur)
    emis.current = valeur
    if (racine.ownerDocument.activeElement === racine) curseurALaFin(racine)
  }, [valeur])

  const lire = (racine: HTMLElement) => lireTexte(racine, { couleurTexte: couleurTexte(racine) })

  const actualiser = () => {
    const racine = saisie.current
    if (!racine) return
    setActifs(stylesIci(racine))
    setEtat(etatLignes(racine))
  }

  const emettre = () => {
    const racine = saisie.current
    if (!racine) return
    const texte = lire(racine)
    actualiser()
    if (texte === emis.current) return
    emis.current = texte
    onChange(texte)
  }

  const focaliser = () => {
    const racine = saisie.current
    if (!racine) return
    racine.focus({ preventScroll: false })
    curseurALaFin(racine)
  }
  useImperativeHandle(ref, () => ({ focus: focaliser }))
  useEffect(() => {
    if (focusAuMontage) focaliser()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** La place qui reste pour `ajout` caractères, le choix en cours étant remplacé. */
  const place = (): number => {
    const racine = saisie.current
    if (!racine) return 0
    const remplace = plageDans(racine)?.toString().length ?? 0
    return maxLength - (lire(racine).length - remplace)
  }

  /** Le champ a le focus et un choix ; sinon on l'y ramène, là où on l'avait laissé. */
  const reprendre = (racine: HTMLElement) => {
    if (plageDans(racine) && racine.ownerDocument.activeElement === racine) return
    racine.focus({ preventScroll: true })
    const memoire = dernierePlage.current
    if (memoire && contient(racine, memoire.startContainer) && contient(racine, memoire.endContainer)) poser(racine, memoire)
    else curseurALaFin(racine)
  }

  /** Les lignes du choix, rangées en `<div>` ; un champ vide reçoit sa première ligne. */
  const lignesChoisies = (racine: HTMLElement): HTMLElement[] => {
    if (racine.childNodes.length > 0 && Array.from(racine.childNodes).some((n) => n.nodeType !== Node.ELEMENT_NODE || n.nodeName === 'BR')) {
      normaliser(racine)
    }
    if (racine.children.length === 0) {
      const div = racine.ownerDocument.createElement('div')
      div.append(racine.ownerDocument.createElement('br'))
      racine.append(div)
      curseurDans(racine, div)
      return [div]
    }
    const plage = plageDans(racine)
    return plage ? lignesDuChoix(racine, plage) : []
  }

  /**
   * Change la forme des lignes choisies. Ce qui ferait dépasser la longueur
   * permise (une marque de liste compte dans le texte gardé) est défait.
   */
  const changerLignes = (calcul: (formes: Forme[]) => Forme[]) => {
    const racine = saisie.current
    if (!racine) return
    reprendre(racine)
    const choisies = lignesChoisies(racine)
    const avant = choisies.map(formeDe)
    const apres = calcul(avant)
    choisies.forEach((l, i) => poserForme(l, apres[i]))
    renumeroter(racine)
    if (lire(racine).length > maxLength) {
      choisies.forEach((l, i) => poserForme(l, avant[i]))
      renumeroter(racine)
    }
    emettre()
  }

  /** Une liste : la même pour toutes les lignes choisies, ou plus de liste si elles l'étaient déjà. */
  const basculerListe = (genre: GenreListe) =>
    changerLignes((formes) => {
      const toutes = formes.every((f) => f.bloc === genre)
      return formes.map((f) =>
        toutes ? PARAGRAPHE : { bloc: genre, niveau: estListe(f.bloc) ? f.niveau : 0, coche: f.bloc === 'case' && f.coche },
      )
    })

  const poserBloc = (bloc: 'titre' | 'intertitre' | 'paragraphe') =>
    changerLignes((formes) => formes.map(() => ({ bloc, niveau: 0, coche: false })))

  const decaler = (pas: 1 | -1) =>
    changerLignes((formes) =>
      formes.map((f) => (estListe(f.bloc) ? { ...f, niveau: Math.min(NIVEAU_MAX, Math.max(0, f.niveau + pas)) } : f)),
    )

  const basculerCases = () =>
    changerLignes((formes) => formes.map((f) => (f.bloc === 'case' ? { ...f, coche: !f.coche } : f)))

  const basculerStyle = (nom: NomStyle) => {
    const racine = saisie.current
    if (!racine) return
    reprendre(racine)
    const doc = racine.ownerDocument
    // Des balises, pas des `style` : `lireTexte` lit les deux, mais c'est ce
    // que les navigateurs écrivent d'eux-mêmes.
    execute(doc, 'styleWithCSS', 'false')
    if (nom === 'rouge') {
      // Retirer le rouge, c'est remettre la couleur du texte.
      execute(doc, 'foreColor', stylesIci(racine).rouge ? couleurTexte(racine) : couleurRouge(racine))
    } else execute(doc, COMMANDES[nom])
    emettre()
  }

  /** Après le retour à la ligne du navigateur : ce que la nouvelle ligne doit être. */
  const suiteDuRetour = (racine: HTMLElement) => {
    const plage = plageDans(racine)
    const ici = plage && ligneDe(racine, plage.startContainer)
    const avant = ici?.previousElementSibling as HTMLElement | null | undefined
    if (!ici || !avant) return
    const fa = formeDe(avant)
    const fi = formeDe(ici)
    // Un navigateur qui ne recopie pas la ligne (Firefox) : la liste continue quand même.
    if (estListe(fa.bloc) && fi.bloc === 'paragraphe') {
      poserForme(ici, { ...fa, coche: false })
      return
    }
    // Après un titre, on écrit du texte.
    if ((fi.bloc === 'titre' || fi.bloc === 'intertitre') && fa.bloc === fi.bloc) {
      if (ligneVide(ici)) poserForme(ici, PARAGRAPHE)
      else if (ligneVide(avant)) poserForme(avant, PARAGRAPHE)
      return
    }
    // Une case neuve n'est pas cochée — l'élément coupé garde sa coche.
    if (fi.bloc === 'case' && fa.bloc === 'case') {
      if (ligneVide(avant) && !ligneVide(ici)) poserForme(avant, { ...fa, coche: false })
      else poserForme(ici, { ...fi, coche: false })
    }
  }

  /**
   * ⌘Z juste après un raccourci : le navigateur remet la marque tapée
   * (« [] ») mais pas la forme, qu'il ne connaît pas — la ligne redevient du
   * texte, comme sur l'iPhone où annuler défait la liste automatique.
   */
  const defaireRaccourci = (racine: HTMLElement) => {
    const plage = plageDans(racine)
    const ici = plage && ligneDe(racine, plage.startContainer)
    if (!ici || formeDe(ici).bloc === 'paragraphe') return
    const fin = racine.ownerDocument.createRange()
    fin.selectNodeContents(ici)
    fin.collapse(false)
    if (lireLigne(texteAvant(ici, fin)).bloc !== 'paragraphe') poserForme(ici, PARAGRAPHE)
  }

  /** « - », « 1. », « [] », « # » puis une espace en début de ligne : la ligne change de forme. */
  const raccourci = (racine: HTMLElement) => {
    const plage = plageDans(racine)
    if (!plage?.collapsed) return
    const ici = ligneDe(racine, plage.startContainer)
    if (!ici || ici.nodeType !== Node.ELEMENT_NODE) return
    const trouve = raccourciDeLigne(texteAvant(ici, plage))
    if (!trouve) return
    // Sur une ligne déjà en liste (celle qu'Entrée vient de continuer), « - »
    // tapé par habitude ne double pas la puce : il choisit la marque, au même cran.
    const avant = formeDe(ici)
    if (estListe(avant.bloc) && trouve.forme.niveau === 0) trouve.forme.niveau = avant.niveau
    const doc = racine.ownerDocument
    const marque = doc.createRange()
    marque.setStart(ici, 0)
    marque.setEnd(plage.startContainer, plage.startOffset)
    poser(racine, marque)
    if (!execute(doc, 'delete')) {
      marque.deleteContents()
      curseurDans(racine, ici)
    }
    const plageApres = plageDans(racine)
    const ligne = (plageApres && ligneDe(racine, plageApres.startContainer)) || ici
    if (!ligne.firstChild) {
      ligne.append(doc.createElement('br'))
      curseurDans(racine, ligne)
    }
    poserForme(ligne, trouve.forme)
    if (trouve.forme.bloc === 'numero') ligne.setAttribute('data-numero', String(trouve.numero || 1))
  }

  // Les écouteurs natifs, posés une fois, appellent la version à jour de ces
  // gestes (le `onChange` du parent change souvent d'identité).
  const appels = useRef({ emettre, decaler, place, actualiser })
  useLayoutEffect(() => {
    appels.current = { emettre, decaler, place, actualiser }
  })

  // `beforeinput` natif : celui de React n'est qu'une imitation, sans les mises en forme.
  useEffect(() => {
    const racine = saisie.current
    if (!racine) return
    const { emettre, decaler, place, actualiser } = {
      emettre: () => appels.current.emettre(),
      decaler: (pas: 1 | -1) => appels.current.decaler(pas),
      place: () => appels.current.place(),
      actualiser: () => appels.current.actualiser(),
    }
    /** Change la forme de la ligne du curseur à la place du geste du navigateur. */
    const remplacer = (e: InputEvent, ligne: HTMLElement, forme: Forme) => {
      e.preventDefault()
      poserForme(ligne, forme)
      renumeroter(racine)
      emettre()
    }
    const avantSaisie = (e: InputEvent) => {
      if (e.inputType === 'formatIndent' || e.inputType === 'formatOutdent') {
        e.preventDefault()
        decaler(e.inputType === 'formatIndent' ? 1 : -1)
        return
      }
      if (e.inputType.startsWith('format') && !FORMATS_PERMIS.has(e.inputType)) {
        e.preventDefault()
        return
      }
      const plage = plageDans(racine)
      const ici = plage?.collapsed && !e.isComposing ? ligneDe(racine, plage.startContainer) : null
      if (ici && ici.nodeType === Node.ELEMENT_NODE) {
        const forme = formeDe(ici)
        // Entrée sur un élément vide : un cran de moins, puis plus de liste ;
        // sur un titre vide, du texte.
        if ((e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') && ligneVide(ici)) {
          if (estListe(forme.bloc)) {
            remplacer(e, ici, forme.niveau > 0 ? { ...forme, niveau: forme.niveau - 1 } : PARAGRAPHE)
            return
          }
          if (forme.bloc !== 'paragraphe') {
            remplacer(e, ici, PARAGRAPHE)
            return
          }
        }
        // Effacer en début de ligne : un cran de moins, puis la puce, avant de
        // toucher au texte.
        if (e.inputType === 'deleteContentBackward' && forme.bloc !== 'paragraphe' && plage && auDebutDeLigne(ici, plage)) {
          remplacer(e, ici, estListe(forme.bloc) && forme.niveau > 0 ? { ...forme, niveau: forme.niveau - 1 } : PARAGRAPHE)
          return
        }
      }
      const ajout =
        e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak'
          ? 1
          : e.inputType === 'insertText' || e.inputType === 'insertReplacementText'
            ? (e.data ?? e.dataTransfer?.getData('text/plain') ?? '').length
            : 0
      if (ajout > 0 && ajout > place()) {
        e.preventDefault()
        return
      }
      // Une majuscule au début de chaque élément — puce, numéro, case, titre —,
      // comme le clavier du téléphone en met une en début de phrase.
      if (e.inputType === 'insertText' && e.data && ici && plage && formeDe(ici).bloc !== 'paragraphe') {
        const [premiere, ...reste] = Array.from(e.data)
        if (/\p{Ll}/u.test(premiere) && auDebutDeLigne(ici, plage)) {
          e.preventDefault()
          if (!inserer(racine, premiere.toLocaleUpperCase('fr-FR') + reste.join(''))) emettre()
        }
      }
    }
    const choixChange = () => {
      const plage = plageDans(racine)
      if (!plage) return
      dernierePlage.current = plage.cloneRange()
      actualiser()
    }
    racine.addEventListener('beforeinput', avantSaisie)
    racine.ownerDocument.addEventListener('selectionchange', choixChange)
    return () => {
      racine.removeEventListener('beforeinput', avantSaisie)
      racine.ownerDocument.removeEventListener('selectionchange', choixChange)
    }
  }, [])

  const surSaisie = (e: FormEvent<HTMLDivElement>) => {
    const racine = saisie.current
    if (!racine) return
    const natif = e.nativeEvent as InputEvent
    if (!natif.isComposing) {
      // La première ligne tapée dans un champ vide arrive à la racine : elle
      // entre dans sa `<div>`, pour pouvoir porter une forme.
      if (Array.from(racine.childNodes).some((n) => n.nodeType !== Node.ELEMENT_NODE || n.nodeName === 'BR')) {
        normaliser(racine)
      }
      if (natif.inputType === 'historyUndo') defaireRaccourci(racine)
      else if (natif.inputType?.startsWith('insert')) {
        // Un retour resté dans la ligne (le `<br>` d'un Maj-Entrée, un « \n »
        // arrivé comme du texte) devient une vraie ligne, comme à la relecture.
        const plage = plageDans(racine)
        const ligne = plage && ligneDe(racine, plage.startContainer)
        const coupee = !!(ligne && plage && couperAuRetour(ligne, plage))
        if (coupee || natif.inputType === 'insertParagraph') suiteDuRetour(racine)
        else raccourci(racine)
      }
      renumeroter(racine)
    }
    emettre()
  }

  const auClavier = (e: KeyboardEvent<HTMLDivElement>) => {
    const racine = saisie.current
    if (!racine) return
    if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const plage = plageDans(racine)
      // Hors d'une liste, Tab garde son rôle : passer au champ suivant.
      if (!plage || !lignesDuChoix(racine, plage).some((l) => estListe(formeDe(l).bloc))) return
      e.preventDefault()
      decaler(e.shiftKey ? -1 : 1)
      return
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      basculerCases()
    }
  }

  /** Toucher la case d'une ligne (dessinée devant elle) la coche ou la décoche. */
  const toucher = (e: MouseEvent<HTMLDivElement>) => {
    const racine = saisie.current
    const ligne = e.target as HTMLElement
    if (!racine || ligne.parentElement !== racine || formeDe(ligne).bloc !== 'case') return
    const vue = racine.ownerDocument.defaultView
    const marge = parseFloat(vue?.getComputedStyle(ligne).paddingLeft ?? '') || 0
    if (e.clientX - ligne.getBoundingClientRect().left >= marge) return
    const forme = formeDe(ligne)
    poserForme(ligne, { ...forme, coche: !forme.coche })
    emettre()
  }

  /** Plusieurs lignes collées : elles arrivent en lignes, leurs listes et leurs titres reconnus. */
  const collerDesLignes = (racine: HTMLElement, lignesCollees: string[]) => {
    const doc = racine.ownerDocument
    reprendre(racine)
    let ligne = lignesChoisies(racine)[0]
    let plage = plageDans(racine)
    if (!ligne || !plage) return
    if (!plage.collapsed) {
      if (!execute(doc, 'delete')) plage.deleteContents()
      plage = plageDans(racine)
      ligne = (plage && ligneDe(racine, plage.startContainer)) || ligne
      if (!plage) return
    }
    // Ce qui suit le curseur passe au bout de la dernière ligne collée.
    const reste = doc.createRange()
    reste.setStart(plage.startContainer, plage.startOffset)
    reste.setEnd(ligne, ligne.childNodes.length)
    const fin = reste.extractContents()
    if ((fin.textContent ?? '') === '') fin.replaceChildren()
    const [premiere, ...suivantes] = lignesCollees
    const etaitVide = ligneVide(ligne)
    if (etaitVide) ligne.querySelectorAll(':scope > br').forEach((br) => br.remove())
    const lue = lireLigne(premiere)
    if (lue.bloc !== 'paragraphe' && etaitVide && formeDe(ligne).bloc === 'paragraphe') {
      poserForme(ligne, lue)
      if (lue.bloc === 'numero') ligne.setAttribute('data-numero', String(lue.numero || 1))
      ligne.append(...noeudsDeLigne(doc, lue.texte))
    } else ligne.append(...noeudsDeLigne(doc, premiere))
    let derniere = ligne
    for (const brute of suivantes) {
      const div = creerLigne(doc, brute)
      derniere.after(div)
      derniere = div
    }
    if (!derniere.firstChild) derniere.append(doc.createElement('br'))
    const repere = derniere.childNodes.length
    if (fin.childNodes.length > 0) {
      derniere.querySelectorAll(':scope > br').forEach((br) => br.remove())
      derniere.append(fin)
    }
    curseurDans(racine, derniere, Math.min(repere, derniere.childNodes.length))
    renumeroter(racine)
  }

  const coller = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault()
    const racine = saisie.current
    if (!racine) return
    const texte = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').slice(0, Math.max(0, place()))
    if (!texte) return
    const lignesCollees = texte.split('\n')
    if (lignesCollees.length > 1 || lireLigne(texte).bloc !== 'paragraphe') {
      collerDesLignes(racine, lignesCollees)
      emettre()
      return
    }
    const doc = racine.ownerDocument
    if (!execute(doc, 'insertText', texte)) {
      const plage = plageDans(racine)
      if (!plage) return
      plage.deleteContents()
      const noeud = doc.createTextNode(texte)
      plage.insertNode(noeud)
      plage.setStartAfter(noeud)
      plage.collapse(true)
      poser(racine, plage)
    }
    emettre()
  }

  const vide = valeur === ''
  const liste = (genre: GenreListe, icone: NomIcone, nom: string) => (
    <Outil etiquette={nom} icone={icone} presse={etat.bloc === genre} onAgir={() => basculerListe(genre)} />
  )
  const style = (nom: Exclude<NomStyle, 'rouge'>, icone: NomIcone, libelle: string) => (
    <Outil etiquette={libelle} icone={icone} presse={Boolean(actifs[nom])} onAgir={() => basculerStyle(nom)} />
  )
  return (
    <div
      className={styles.cadre}
      style={{ '--lignes': lignes } as CSSProperties}
      data-ecrit={barre.visible || undefined}
      onFocus={barre.surFocus}
      onBlur={barre.surSortie}
    >
      {/* Visible quand on écrit, en tête du champ : le texte défile dessous,
          rien ne passe sous le clavier. Les boutons ne prennent pas le focus :
          le clavier reste ouvert, le choix aussi. */}
      <div className={styles.outils} role="group" aria-label="Mise en forme">
        <div className={styles.rangee}>
          <Outil etiquette="Styles du texte" deplie={formats} controle={idFormats} onAgir={() => setFormats((o) => !o)}>
            <span aria-hidden="true" className={styles.aa}>
              Aa
            </span>
          </Outil>
          {liste('case', 'liste-cases', 'Liste à cocher')}
          {liste('puce', 'liste-puces', 'Liste à puces')}
          {liste('numero', 'liste-numeros', 'Liste numérotée')}
          <Outil etiquette="Moins de retrait" icone="retrait-moins" inactif={!etat.moins} onAgir={() => decaler(-1)} />
          <Outil etiquette="Plus de retrait" icone="retrait-plus" inactif={!etat.plus} onAgir={() => decaler(1)} />
        </div>
        {formats && (
          <div id={idFormats} className={styles.formats}>
            <div className={styles.rangee}>
              <Outil etiquette="Titre" enClair presse={etat.bloc === 'titre'} onAgir={() => poserBloc('titre')}>
                Titre
              </Outil>
              <Outil etiquette="Intertitre" enClair presse={etat.bloc === 'intertitre'} onAgir={() => poserBloc('intertitre')}>
                Intertitre
              </Outil>
              <Outil etiquette="Texte" enClair presse={etat.bloc === 'paragraphe'} onAgir={() => poserBloc('paragraphe')}>
                Texte
              </Outil>
            </div>
            <div className={styles.rangee}>
              {style('gras', 'gras', 'Gras')}
              {style('italique', 'italique', 'Italique')}
              {style('souligne', 'souligne', 'Souligné')}
              {style('barre', 'barre', 'Barré')}
              <Outil etiquette="Rouge" presse={Boolean(actifs.rouge)} onAgir={() => basculerStyle('rouge')}>
                <span aria-hidden="true" className={styles.rouge}>
                  A
                </span>
              </Outil>
            </div>
          </div>
        )}
      </div>
      <div className={styles.zone}>
        <div
          ref={saisie}
          id={id}
          className={styles.saisie}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={etiquette}
          aria-labelledby={etiquettePar}
          aria-placeholder={exemple}
          spellCheck
          onInput={surSaisie}
          onPaste={coller}
          onKeyDown={auClavier}
          onClick={toucher}
        />
        {vide && exemple && (
          <span className={styles.exemple} aria-hidden="true">
            {exemple}
          </span>
        )}
      </div>
    </div>
  )
}
