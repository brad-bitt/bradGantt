/**
 * Le mouvement des listes : ce qui arrive glisse en place, ce qui part s'efface, ce qui change
 * de rang ou de colonne s'y déplace. Une seule mécanique pour le Gantt et les tickets, branchée
 * à l'endroit où toutes leurs modifications passent (le coureur optimiste, `lib/optimistic`).
 *
 * Technique FLIP : on relève la position de chaque élément repéré AVANT la modification, on
 * l'applique (rendu React synchrone par `flushSync`), on relève APRÈS, puis on joue l'écart
 * par l'API Web Animations — rien n'est écrit dans le DOM de React, rien à nettoyer.
 *
 * Un élément retiré par React n'est plus dans le document, mais le nœud détaché existe encore :
 * on le repose UNE fraction de seconde, en position absolue, dans son ancien parent (donc rogné
 * comme avant par les conteneurs qui défilent), le temps de l'effacer, puis on l'enlève.
 *
 * Rien ne bouge si le téléphone réduit les animations, ni hors d'un vrai navigateur (jsdom n'a
 * pas `Element.animate`) : les tests restent instantanés.
 */
import { flushSync } from 'react-dom'

/** Les éléments suivis, par l'attribut qui porte déjà leur identifiant. */
const REPERES = ['data-row-task-id', 'data-task-id', 'data-ticket-id', 'data-ticket-row-id', 'data-anim-id'] as const

export const DUREE_DEPLACEMENT = 280
export const DUREE_ENTREE = 260
export const DUREE_SORTIE = 200
const COURBE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const COURBE_SORTIE = 'cubic-bezier(0.4, 0, 1, 1)'

export function mouvementPermis(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return false
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return true
  }
}

interface Releve {
  el: HTMLElement
  rect: DOMRect
  parent: HTMLElement | null
}

function relever(): Map<string, Releve> {
  const releves = new Map<string, Releve>()
  for (const attr of REPERES) {
    for (const el of document.querySelectorAll<HTMLElement>(`[${attr}]`)) {
      const cle = `${attr}:${el.getAttribute(attr)}`
      if (releves.has(cle)) continue
      releves.set(cle, { el, rect: el.getBoundingClientRect(), parent: el.parentElement })
    }
  }
  return releves
}

/** Un élément de taille nulle (replié, caché) ou hors de l'écran n'a rien à montrer. */
function visible(rect: DOMRect): boolean {
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight
}

/**
 * Amène une ligne dans le champ, VERTICALEMENT seulement. `scrollIntoView` ramenait aussi la
 * frise à gauche (la colonne des noms est collante, sa position de mise en page est au bord
 * gauche) : un défilement qui durait encore après coup et fermait le menu qu'on venait d'ouvrir.
 */
function allerVers(el: HTMLElement, rect: DOMRect) {
  let parent = el.parentElement
  while (parent && !/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement
  const haut = parent ? parent.getBoundingClientRect().top : 0
  const bas = parent ? parent.getBoundingClientRect().bottom : window.innerHeight
  const ecart = rect.top < haut ? rect.top - haut - 8 : rect.bottom > bas ? rect.bottom - bas + 8 : 0
  if (ecart === 0) return
  if (parent) parent.scrollBy({ top: ecart, behavior: 'smooth' })
  else window.scrollBy({ top: ecart, behavior: 'smooth' })
}

function entrer(el: HTMLElement, delai = 0) {
  el.animate(
    [
      { opacity: 0, transform: 'translateY(-6px) scale(0.98)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: DUREE_ENTREE, easing: COURBE, delay: delai, fill: 'backwards' },
  )
}

/** Les lignes qu'on lit (pas les barres de la frise, qui ont leur propre fond de couleur). */
const LIGNES = ['data-row-task-id', 'data-ticket-id', 'data-ticket-row-id']
export const DUREE_SURLIGNAGE = 1600

/**
 * La ligne qu'on vient d'ajouter : on va jusqu'à elle si elle est hors de vue (une tâche neuve
 * se range en bas de la liste, souvent sous le pli), et elle s'allume d'or un instant — sans
 * cela, « Créer » fermait la fenêtre et rien ne disait où la tâche était passée.
 */
function signaler(el: HTMLElement, rect: DOMRect) {
  let delai = 0
  if (rect.height > 0 && !visible(rect)) {
    allerVers(el, rect)
    delai = 250
  }
  entrer(el, delai)
  const or = getComputedStyle(document.documentElement).getPropertyValue('--color-accent-soft').trim()
  if (or) {
    el.animate(
      [{ backgroundColor: or }, { backgroundColor: or, offset: 0.4 }, { backgroundColor: 'transparent' }],
      { duration: DUREE_SURLIGNAGE, delay: delai, easing: 'ease-out' },
    )
  }
}

function deplacer(el: HTMLElement, dx: number, dy: number) {
  el.animate(
    [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
    { duration: DUREE_DEPLACEMENT, easing: COURBE },
  )
}

/** Repose le nœud détaché à son ancienne place, l'efface, puis le retire pour de bon. */
function sortir({ el, rect, parent }: Releve) {
  if (!parent || !parent.isConnected || !visible(rect)) return
  const boite = parent.getBoundingClientRect()
  const statique = getComputedStyle(parent).position === 'static'
  if (statique) parent.style.position = 'relative'
  const fantome = el
  fantome.setAttribute('aria-hidden', 'true')
  fantome.setAttribute('inert', '')
  // Plus aucun repère : le fantôme ne doit pas être relevé par une modification suivante, ni
  // trouvé par un `querySelector` de l'appli ou des tests pendant qu'il s'efface.
  for (const attr of REPERES) fantome.removeAttribute(attr)
  Object.assign(fantome.style, {
    position: 'absolute',
    left: `${rect.left - boite.left - parent.clientLeft + parent.scrollLeft}px`,
    top: `${rect.top - boite.top - parent.clientTop + parent.scrollTop}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    pointerEvents: 'none',
    zIndex: '1',
  })
  parent.appendChild(fantome)
  const animation = fantome.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateX(-12px) scale(0.97)' },
    ],
    { duration: DUREE_SORTIE, easing: COURBE_SORTIE, fill: 'forwards' },
  )
  const finir = () => {
    fantome.remove()
    if (statique) parent.style.position = ''
  }
  animation.onfinish = finir
  animation.oncancel = finir
}

/**
 * Applique `modifier` en animant ce qui arrive, part ou se déplace parmi les éléments repérés.
 * Sans mouvement permis, applique simplement.
 */
export function animerChangement(modifier: () => void): void {
  if (!mouvementPermis()) {
    modifier()
    return
  }
  const avant = relever()
  flushSync(modifier)
  const apres = relever()

  const neuves = [...apres].filter(([cle]) => !avant.has(cle))
  const lignesNeuves = neuves.filter(([cle]) => LIGNES.some((a) => cle.startsWith(`${a}:`)))
  // Une seule ligne neuve : c'est un ajout qu'on vient de faire, on la montre. Plusieurs (un
  // groupe qu'on déplie), elles arrivent simplement.
  const aSignaler = lignesNeuves.length === 1 ? lignesNeuves[0][0] : null

  for (const [cle, { el, rect }] of apres) {
    const ancien = avant.get(cle)
    if (!ancien) {
      if (cle === aSignaler) signaler(el, rect)
      else if (visible(rect)) entrer(el)
      continue
    }
    const dx = ancien.rect.left - rect.left
    const dy = ancien.rect.top - rect.top
    if ((Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) && (visible(rect) || visible(ancien.rect))) deplacer(el, dx, dy)
  }
  for (const [cle, releve] of avant) {
    if (!apres.has(cle) && !releve.el.isConnected) sortir(releve)
  }
}

/** Anime un élément qui va disparaître côté serveur (une carte de projet, un membre). Rend une promesse résolue à la fin. */
export function effacer(el: Element | null): Promise<void> {
  if (!el || !mouvementPermis()) return Promise.resolve()
  const animation = (el as HTMLElement).animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'scale(0.96)' },
    ],
    { duration: DUREE_SORTIE, easing: COURBE_SORTIE, fill: 'forwards' },
  )
  return animation.finished.then(() => undefined, () => undefined)
}

/** Rend à un élément son apparence, si l'action qu'on animait a échoué. */
export function retablir(el: Element | null) {
  for (const a of (el as HTMLElement | null)?.getAnimations?.() ?? []) a.cancel()
}
