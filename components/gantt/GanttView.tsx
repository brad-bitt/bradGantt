'use client'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useGanttStore, selectCanEdit } from '@/lib/gantt/store'
import { computeLayout, type Layout } from '@/lib/gantt/layout'
import { COMPACT_BREAKPOINT, HEADER_HEIGHT, PX_PER_DAY, ancreDeVue, dateToX, defilementPourAncre, defilementVersBarre, initialScrollLeft, sidebarWidthFor, xToDate, type AncreVue } from '@/lib/gantt/geometry'
import { daysBetween } from '@/lib/gantt/dates'
import { mouvementPermis } from '@/lib/anim/mouvement'

/** Durée du passage d'un zoom à l'autre : assez pour suivre la date du centre, pas plus. */
const DUREE_ZOOM = 320
import { Sidebar } from './Sidebar'
import { TimelineHeader } from './TimelineHeader'
import { TimelineGrid } from './TimelineGrid'
import { TaskBar } from './TaskBar'
import { MilestoneMark } from './MilestoneMark'
import { GroupBar } from './GroupBar'
import { DependencyArrows } from './DependencyArrows'
import { EmptyProject } from './EmptyProject'
import { useOpenContextMenu } from './ContextMenu'
import { useTimelineDrag, type TimelineDragHandlers } from './useTimelineDrag'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'
import { useReorderDrag, type ReorderDragHandlers } from './useReorderDrag'

export interface GanttViewContextValue {
  layout: Layout
  canEdit: boolean
  drag: TimelineDragHandlers
  reorder: ReorderDragHandlers
  /** Largeur courante de la sidebar : 300 px au bureau, réduite sur un écran étroit. */
  sidebarWidth: number
  /** Écran étroit (téléphone) : retraits resserrés, carte d'accueil pleine largeur. */
  compact: boolean
  /** Largeur choisie à la souris (bureau), gardée sur l'appareil. `null` : la largeur par défaut. */
  setSidebarWidth?: (w: number | null) => void
}

/** Clé de la largeur choisie : une préférence de l'appareil, pas du projet. */
export const SIDEBAR_WIDTH_KEY = 'bradgantt:largeur-taches'
export const SIDEBAR_MIN = 200
export const SIDEBAR_MAX = 560

function readSidebarWidth(): number | null {
  try {
    const v = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY))
    return Number.isFinite(v) && v >= SIDEBAR_MIN && v <= SIDEBAR_MAX ? v : null
  } catch { return null }
}

export const GanttViewContext = createContext<GanttViewContextValue | null>(null)

export function useGanttView() {
  const ctx = useContext(GanttViewContext)
  if (!ctx) throw new Error('useGanttView hors de GanttView')
  return ctx
}

/** Comme `useGanttView`, mais `null` hors de la frise (la carte d'un projet vide, seule sur téléphone). */
export function useGanttViewOptionnel() {
  return useContext(GanttViewContext)
}

export function GanttView() {
  const projectId = useGanttStore((s) => s.projectId)
  const tasks = useGanttStore((s) => s.tasks)
  const dependencies = useGanttStore((s) => s.dependencies)
  // `dragState` est l'ÉTAT du geste (l'aperçu, qui entre dans `computeLayout`) ; `drag`, plus
  // bas, en est le jeu de *poignées*. Deux choses distinctes, deux noms distincts.
  const dragState = useGanttStore((s) => s.drag)
  const zoom = useGanttStore((s) => s.zoom)
  const today = useGanttStore((s) => s.today)
  const jourJ = useGanttStore((s) => s.jourJ)
  const canEdit = useGanttStore(selectCanEdit)
  const select = useGanttStore((s) => s.select)
  const scrollTarget = useGanttStore((s) => s.scrollTarget)
  /** Numéro de la dernière demande de recentrage servie : chacune ne s'applique qu'une fois. */
  const servedSeq = useRef(0)
  const timelineRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  /**
   * Clé du dernier recentrage appliqué. Le recentrage est ONE-SHOT par (projet, zoom) : sans ce
   * verrou, l'effet se rejouerait à chaque changement de `layout` (donc à chaque image du
   * glisser-déposer de la tâche 11 et à chaque défilement automatique de la tâche 12) et
   * ramènerait de force la vue sur aujourd'hui, en travers de ce que fait l'utilisateur.
   */
  const centeredKey = useRef<string | null>(null)
  /**
   * Largeur du conteneur défilant, mesurée UNE FOIS au montage puis à chaque redimensionnement —
   * jamais pendant le rendu. `computeLayout` tourne à chaque image du glisser-déposer : y lire le
   * DOM forcerait un recalcul de mise en page 60 fois par seconde. `null` = pas encore mesurée.
   */
  const [viewportWidth, setViewportWidth] = useState<number | null>(null)
  const drag = useTimelineDrag(timelineRef)
  const reorder = useReorderDrag()
  const openMenu = useOpenContextMenu()
  useKeyboardShortcuts()

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // `setState` avec la même valeur ne re-rend pas : observer ne peut pas s'emballer.
    const measure = () => setViewportWidth(el.clientWidth)
    measure()
    // jsdom n'implémente pas ResizeObserver ; le repli sur `resize` couvre le seul cas qui
    // change la largeur ici (la fenêtre), la sidebar étant de largeur fixe.
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // La sidebar se resserre sur un écran étroit : à 300 px fixes, un téléphone de 390 px ne
  // montrait que 90 px de timeline. Dérivée de la même mesure que la largeur visible.
  const compact = viewportWidth !== null && viewportWidth < COMPACT_BREAKPOINT
  const [chosenWidth, setChosenWidth] = useState<number | null>(null)
  useEffect(() => { setChosenWidth(readSidebarWidth()) }, [])
  const setSidebarWidth = useCallback((w: number | null) => {
    const v = w === null ? null : Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, w)))
    setChosenWidth(v)
    try { if (v === null) localStorage.removeItem(SIDEBAR_WIDTH_KEY); else localStorage.setItem(SIDEBAR_WIDTH_KEY, String(v)) } catch { /* stockage refusé : la largeur vaut pour la session */ }
  }, [])
  // Au téléphone, la largeur reste calculée : élargir la colonne y mangerait la frise.
  const sidebarWidth = compact || chosenWidth === null ? sidebarWidthFor(viewportWidth) : chosenWidth
  // Largeur visible de la TIMELINE : le conteneur moins la sidebar collante qui en masque
  // les premiers pixels. Bornée à zéro pour un conteneur plus étroit que la sidebar.
  const visibleTimelineWidth = Math.max((viewportWidth ?? 0) - sidebarWidth, 0)

  const layout = useMemo(
    () => computeLayout({ tasks, dependencies }, dragState, zoom, today, visibleTimelineWidth, jourJ),
    [tasks, dependencies, dragState, zoom, today, visibleTimelineWidth, jourJ],
  )
  const value = useMemo<GanttViewContextValue>(
    () => ({ layout, canEdit, drag, reorder, sidebarWidth, compact, setSidebarWidth }),
    [layout, canEdit, drag, reorder, sidebarWidth, compact, setSidebarWidth],
  )

  // Sans recentrage, la vue s'ouvre sur `scrollLeft = 0`, soit un mois avant la première tâche :
  // l'écran principal de l'application paraît vide, y compris juste après la création d'un projet.
  useEffect(() => {
    const el = scrollRef.current
    // Tant que la largeur n'est pas mesurée, la plage n'est pas encore étendue et le contenu peut
    // être plus étroit que l'écran : le navigateur ramènerait le défilement à 0. On attend donc la
    // mesure pour ne dépenser l'unique recentrage qu'une fois la timeline à sa largeur définitive.
    if (!el || viewportWidth === null) return
    // Un recentrage par PROJET : changer de zoom garde ce qu'on regardait (effet suivant).
    const key = projectId
    if (centeredKey.current === key) return
    centeredKey.current = key
    el.scrollLeft = initialScrollLeft(dateToX(today, layout.range, zoom), el.clientWidth, sidebarWidth)
    ancre.current = ancreDeVue(el.scrollLeft, el.clientWidth - sidebarWidth, layout.range, zoom)
  }, [projectId, zoom, today, layout.range, viewportWidth, sidebarWidth])

  // La date regardée, relevée à chaque défilement. Les refs donnent la plage et le zoom DU
  // MOMENT : le défilement qu'un zoom provoque se relève donc à la bonne échelle.
  const ancre = useRef<AncreVue | null>(null)
  const echelle = useRef({ range: layout.range, zoom, visible: visibleTimelineWidth })
  echelle.current = { range: layout.range, zoom, visible: visibleTimelineWidth }
  const releverAncre = useCallback(() => {
    const el = scrollRef.current
    if (!el || viewportWidth === null) return
    const { range, zoom: z, visible } = echelle.current
    ancre.current = ancreDeVue(el.scrollLeft, visible, range, z)
  }, [viewportWidth])

  // Changer de zoom : la même date reste au milieu, et la frise se resserre (ou s'étire) depuis
  // elle au lieu de sauter. Avant la peinture, pour qu'aucune image ne montre le saut.
  const zoomPrecedent = useRef(zoom)
  const enteteRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const avant = zoomPrecedent.current
    zoomPrecedent.current = zoom
    const el = scrollRef.current
    if (avant === zoom || !el || !ancre.current) return
    const visible = el.clientWidth - sidebarWidth
    el.scrollLeft = defilementPourAncre(ancre.current, visible, layout.range, zoom)
    if (!mouvementPermis()) return
    const x = (daysBetween(layout.range.start, ancre.current.date) + ancre.current.fraction) * PX_PER_DAY[zoom]
    const depart = Math.min(1.5, Math.max(0.65, PX_PER_DAY[avant] / PX_PER_DAY[zoom]))
    const cibles = [timelineRef.current, enteteRef.current?.lastElementChild as HTMLElement | null | undefined]
    for (const cible of cibles) {
      if (!cible) continue
      cible.style.transformOrigin = `${x}px 50%`
      cible.animate(
        [{ transform: `scaleX(${depart})`, opacity: 0.35 }, { transform: 'scaleX(1)', opacity: 1 }],
        { duration: DUREE_ZOOM, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', id: 'zoom' },
      )
    }
  }, [zoom, layout.range, sidebarWidth])

  // Recentrage À LA DEMANDE (« Aujourd'hui », mise en évidence du retard). Même calcul que le
  // recentrage d'ouverture, mais déclenché par un numéro de demande : une demande servie ne se
  // rejoue pas quand `layout` change à chaque image d'un glisser.
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !scrollTarget || viewportWidth === null || scrollTarget.seq === servedSeq.current) return
    servedSeq.current = scrollTarget.seq
    if (scrollTarget.fin) {
      // Une barre touchée dans la colonne des noms : on va jusqu'à elle, seulement si elle est
      // hors champ, et en douceur — on suit des yeux le trajet de la frise.
      // La barre AFFICHÉE d'abord : celle d'un groupe suit ses tâches, ses dates enregistrées
      // peuvent être loin d'elle — la frise partait alors ailleurs que sur le groupe touché.
      const rect = scrollTarget.tache ? layout.rects[scrollTarget.tache] : undefined
      const debut = rect ? rect.x : dateToX(scrollTarget.date, layout.range, zoom)
      const fin = rect ? rect.x + Math.max(rect.width, PX_PER_DAY[zoom]) : dateToX(scrollTarget.fin, layout.range, zoom) + PX_PER_DAY[zoom]
      const cible = defilementVersBarre(debut, fin, el.scrollLeft, el.clientWidth - sidebarWidth)
      if (cible !== null) el.scrollTo({ left: cible, behavior: 'smooth' })
      return
    }
    el.scrollLeft = initialScrollLeft(dateToX(scrollTarget.date, layout.range, zoom), el.clientWidth, sidebarWidth)
  }, [scrollTarget, layout.range, layout.rects, zoom, viewportWidth, sidebarWidth])

  return (
    <GanttViewContext.Provider value={value}>
      <div ref={scrollRef} onScroll={releverAncre} data-testid="gantt-scroll" className="relative flex-1 overflow-auto bg-paper">
        {/* `min-h-full` + colonne flex : sur un projet de quelques lignes, la grille et la sidebar
            s'arrêtaient net en plein écran, laissant le fond crème nu et le bord droit de la
            sidebar interrompu. Le corps s'étire désormais jusqu'en bas du conteneur. */}
        {/* Pas de `minHeight` en style inline : il l'emporterait sur `min-h-full`. La hauteur
            naturelle du contenu (en-tête + lignes) joue déjà ce rôle, `min-h-full` ne fait que
            l'étirer quand le contenu est plus court que le conteneur. */}
        {/* `data-testid` : c'est la largeur de CE bloc qui dit si la timeline remplit l'écran.
            Le `scrollWidth` du conteneur ne le dit pas — il vaut au minimum son `clientWidth`,
            donc il affichait déjà « 1280 sur 1280 » alors que le contenu n'en faisait que 584. */}
        <div
          data-testid="gantt-content"
          className="relative flex min-h-full flex-col"
          style={{ width: sidebarWidth + layout.width }}
        >
          <div ref={enteteRef} className="sticky top-0 z-30 flex" style={{ height: HEADER_HEIGHT }}>
            <div
              className="sticky left-0 z-40 flex items-center border-b border-r border-line bg-surface px-3 font-display font-medium"
              style={{ width: sidebarWidth, minWidth: sidebarWidth }}
            >
              Tâches
            </div>
            <TimelineHeader />
          </div>
          {/* Message ancré au bord gauche du CONTENEUR défilé, pas au contenu : posé en `absolute`
              dans la timeline, le recentrage sur aujourd'hui le poussait hors du champ (mesuré à
              x = -639 sur un projet neuf), et l'utilisateur atterrissait sur une grille nue sans
              la moindre indication. `sticky left-0` le maintient visible quel que soit le
              défilement horizontal — même technique que la cellule « Tâches » de l'en-tête. */}
          {/* `my-4` et non `mt-4` : la marge haute seule laissait la boîte collée au corps de la
              grille juste en dessous. La marge est verticale, jamais horizontale — un `ml`/`mx`
              décalerait la boîte à l'intérieur de son conteneur défilé et le `sticky left-4`,
              qui se mesure sur le CONTENEUR, cesserait de la ramener au même endroit. */}
          {/* En SURIMPRESSION et non dans le flux : posée en bloc, la carte poussait la grille
              et la sidebar de toute sa hauteur vers le bas, et le bord droit de la sidebar
              commençait à mi-écran. Le conteneur est neutre au pointeur, la carte le reprend. */}
          {layout.rows.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 z-20" style={{ top: HEADER_HEIGHT + 24 }}>
              <EmptyProject />
            </div>
          )}
          {/* `flex-1` : le corps prend toute la hauteur restante ; ses deux enfants (sidebar et
              timeline) s'étirent avec lui par `align-items: stretch`, d'où des hauteurs en
              `minHeight` et non plus en `height` fixe. */}
          <div className="flex flex-1">
            <Sidebar />
            {/* Le suivi et le relâchement du geste sont écoutés ici, pas sur la barre : dès le
                premier pixel parcouru le pointeur en sort. `onPointerCancel` a son PROPRE
                gestionnaire : un geste repris par le système n'a jamais été relâché par
                l'utilisateur, il s'abandonne au lieu de s'enregistrer. */}
            <div
              ref={timelineRef}
              className="relative"
              style={{ width: layout.width, minHeight: Math.max(layout.height, 1) }}
              // Clic sur le FOND de la timeline (et non sur une barre) : on désélectionne. Le
              // test `e.target === e.currentTarget` suffit parce que `TimelineGrid` est en
              // `pointer-events-none` — le clic entre deux barres atteint bien ce conteneur.
              onPointerDown={(e) => { if (e.target === e.currentTarget) select(null) }}
              // Clic droit sur le FOND : le menu propose de créer ici, à la date sous le pointeur.
              // Sur une barre, c'est la barre qui ouvre le sien et l'événement n'arrive pas ici.
              onContextMenu={(e) => {
                if (e.target !== e.currentTarget) return
                const rect = e.currentTarget.getBoundingClientRect()
                openMenu(e, { kind: 'timeline', date: xToDate(e.clientX - rect.left, layout.range, zoom) })
              }}
              onPointerMove={drag.onPointerMove}
              onPointerUp={drag.onPointerUp}
              onPointerCancel={drag.onPointerCancel}
            >
              <TimelineGrid />
              {layout.rows.map((row) => {
                const rect = layout.rects[row.task.id]
                if (row.task.type === 'milestone') return <MilestoneMark key={row.task.id} task={row.task} rect={rect} />
                if (row.task.type === 'group') return <GroupBar key={row.task.id} task={row.task} rect={rect} />
                return <TaskBar key={row.task.id} task={row.task} rect={rect} />
              })}
              <DependencyArrows />
            </div>
          </div>
        </div>
      </div>
    </GanttViewContext.Provider>
  )
}
