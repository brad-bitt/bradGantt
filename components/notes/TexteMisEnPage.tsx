import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { lireLigne, miseEnPage, morceaux, segments } from '@/lib/notes/miseEnPage'
import type { ElementListe, GenreListe, Styles } from '@/lib/notes/miseEnPage'
import styles from './TexteMisEnPage.module.css'

/**
 * Un morceau dans ses styles, du plus intérieur au plus extérieur : barré,
 * souligné, italique, gras, puis le rouge qui les enveloppe tous.
 */
function habiller(contenu: ReactNode, s: Styles): ReactNode {
  let n = contenu
  if (s.barre) n = <s className={styles.barre}>{n}</s>
  if (s.souligne) n = <u className={styles.souligne}>{n}</u>
  if (s.italique) n = <em className={styles.italique}>{n}</em>
  if (s.gras) n = <strong className={styles.gras}>{n}</strong>
  if (s.rouge) {
    n = (
      <span className={styles.rouge} data-rouge="">
        {n}
      </span>
    )
  }
  return n
}

/** Une ligne, ses styles, ses liens ouverts à part (on garde le carnet sous la main). */
function Ligne({ texte }: { texte: string }) {
  return (
    <>
      {segments(texte).map((s, i) => (
        <Fragment key={i}>
          {habiller(
            s.lien ? (
              <a className={styles.lien} href={s.lien} target="_blank" rel="noopener noreferrer">
                {s.texte}
              </a>
            ) : (
              s.texte
            ),
            s,
          )}
        </Fragment>
      ))}
    </>
  )
}

interface Noeud {
  element: ElementListe
  enfants: Noeud[]
}

/** Les éléments d'une liste rangés sous leur parent : un cran de plus = un enfant. */
function arbre(elements: ElementListe[]): Noeud[] {
  const racines: Noeud[] = []
  const pile: Noeud[] = []
  for (const element of elements) {
    const noeud = { element, enfants: [] }
    while (pile.length > 0 && (pile.at(-1) as Noeud).element.niveau >= element.niveau) pile.pop()
    const parent = pile.at(-1)
    if (parent) parent.enfants.push(noeud)
    else racines.push(noeud)
    pile.push(noeud)
  }
  return racines
}

/** Une puce et une case vont dans une `ul`, un numéro dans une `ol` : deux sortes, deux listes. */
const sorte = (g: GenreListe) => (g === 'numero' ? 'ol' : g === 'case' ? 'cases' : 'ul')

/** Les frères qui se suivent et sont de la même sorte forment une liste. */
function enListes(noeuds: Noeud[]): Noeud[][] {
  const groupes: Noeud[][] = []
  for (const n of noeuds) {
    const dernier = groupes.at(-1)
    if (dernier && sorte(dernier[0].element.genre) === sorte(n.element.genre)) dernier.push(n)
    else groupes.push([n])
  }
  return groupes
}

function Liste({ noeuds, onCocher }: { noeuds: Noeud[]; onCocher?: (ligne: number) => void }) {
  return (
    <>
      {enListes(noeuds).map((groupe, i) => {
        const genre = groupe[0].element.genre
        const elements = groupe.map((n) => (
          <Element key={n.element.ligne} noeud={n} onCocher={onCocher} />
        ))
        if (genre === 'numero') {
          const debut = groupe[0].element.numero
          return (
            <ol key={i} className={styles.liste} start={debut > 1 ? debut : undefined}>
              {elements}
            </ol>
          )
        }
        return (
          <ul key={i} className={genre === 'case' ? `${styles.liste} ${styles.cases}` : styles.liste}>
            {elements}
          </ul>
        )
      })}
    </>
  )
}

function Element({ noeud, onCocher }: { noeud: Noeud; onCocher?: (ligne: number) => void }) {
  const { element, enfants } = noeud
  const sousListe = enfants.length > 0 && <Liste noeuds={enfants} onCocher={onCocher} />
  if (element.genre !== 'case') {
    return (
      <li>
        <Ligne texte={element.texte} />
        {sousListe}
      </li>
    )
  }
  // Une vraie case, nommée par son texte : sans geste fourni, elle se montre
  // sans se cocher (la note se coche là où elle s'enregistre).
  return (
    <li className={styles.element} data-coche={element.coche ? '' : undefined}>
      <label className={styles.ligneCase}>
        <span className={styles.boite}>
          <input
            type="checkbox"
            className={styles.case}
            checked={element.coche}
            disabled={!onCocher}
            onChange={() => onCocher?.(element.ligne)}
          />
          <span className={styles.coche} aria-hidden="true" />
        </span>
        <span className={styles.texteCase}>
          <Ligne texte={element.texte} />
        </span>
      </label>
      {sousListe}
    </li>
  )
}

/**
 * Le texte d'une note, mis en page (`miseEnPage`) : paragraphes, titres,
 * listes à puces, numérotées et à cocher (imbriquées), liens, et les styles
 * d'une ligne. Dans la police du récit, comme les notes du carnet.
 *
 * `onCocher(ligne)` rend les cases cochables : il reçoit l'indice de la ligne
 * dans le texte (`basculerCase`). Sans lui, elles se montrent, inertes.
 */
export function TexteMisEnPage({
  texte,
  className,
  onCocher,
}: {
  texte: string
  className?: string
  onCocher?: (ligne: number) => void
}) {
  return (
    <div className={className ? `${styles.texte} ${className}` : styles.texte}>
      {miseEnPage(texte).map((bloc, i) => {
        if (bloc.type === 'titre' || bloc.type === 'intertitre') {
          const Titre = bloc.type === 'titre' ? 'h3' : 'h4'
          return (
            <Titre key={i} className={bloc.type === 'titre' ? styles.titre : styles.intertitre}>
              <Ligne texte={bloc.texte} />
            </Titre>
          )
        }
        if (bloc.type === 'liste') {
          return (
            <div key={i} className={styles.blocListe}>
              <Liste noeuds={arbre(bloc.elements)} onCocher={onCocher} />
            </div>
          )
        }
        return (
          <p key={i} className={styles.paragraphe}>
            {bloc.lignes.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Ligne texte={l} />
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}

const MARQUES_APERCU: Record<GenreListe, string> = {
  puce: styles.marquePuce,
  numero: styles.marqueNumero,
  case: styles.marqueCase,
}

/**
 * Le texte d'une note là où il ne se met pas en page — dans un bouton (une
 * ligne qu'on touche), où listes, titres, liens et cases sont interdits : des
 * `span` seulement, une ligne par ligne écrite (le parent garde les retours à
 * la ligne, `white-space: pre-wrap`), la puce, le numéro ou la case dessinés
 * devant, et les styles. Les lignes vides se taisent : c'est un extrait.
 */
export function ApercuNote({ texte }: { texte: string }) {
  const lignes = texte.split(/\r?\n/).filter((l) => l.trim() !== '')
  return (
    <>
      {lignes.map((brute, i) => {
        const lue = lireLigne(brute)
        const contenu = morceaux(lue.texte.trim()).map((m, j) => <Fragment key={j}>{habiller(m.texte, m)}</Fragment>)
        let ligne: ReactNode = contenu
        if (lue.bloc === 'titre' || lue.bloc === 'intertitre') {
          ligne = <span className={styles.titreApercu}>{contenu}</span>
        } else if (lue.bloc !== 'paragraphe') {
          ligne = (
            <span
              className={styles.elementApercu}
              data-coche={lue.coche ? '' : undefined}
              style={lue.niveau > 0 ? { marginLeft: `${lue.niveau * 1.1}em` } : undefined}
            >
              <span
                aria-hidden="true"
                className={MARQUES_APERCU[lue.bloc]}
                data-numero={lue.bloc === 'numero' ? `${lue.numero || 1}.` : undefined}
              />
              {contenu}
            </span>
          )
        }
        return (
          <Fragment key={i}>
            {i > 0 && '\n'}
            {ligne}
          </Fragment>
        )
      })}
    </>
  )
}
