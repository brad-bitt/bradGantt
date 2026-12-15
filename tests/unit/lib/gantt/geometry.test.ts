import { ancreDeVue, defilementPourAncre,
  PX_PER_DAY, ROW_HEIGHT, BAR_INSET, computeRange, dateToX, xToDate, pxToDays, barRect,
  timelineWidth, dayColumns, monthCells, subCells, arrowPath, initialScrollLeft, SIDEBAR_WIDTH,
  sidebarWidthFor, COMPACT_BREAKPOINT, SIDEBAR_MIN_WIDTH,
  RESIZE_HANDLE_PX, resizeHandleWidth, extendRangeToWidth,
  defilementVersBarre,
} from '@/lib/gantt/geometry'
import type { Zoom } from '@/lib/gantt/types'

const today = '2026-08-31'

describe('computeRange', () => {
  it('sans tâche : aujourd\'hui ± 30 jours', () => {
    expect(computeRange([], today)).toEqual({ start: '2026-08-01', end: '2026-09-30' })
  })
  it('élargit à min − 7 et max + 30', () => {
    const r = computeRange([{ startDate: '2026-06-15', endDate: '2026-12-01' }], today)
    expect(r).toEqual({ start: '2026-06-08', end: '2026-12-31' })
  })
})

describe('conversions', () => {
  const range = { start: '2026-08-01', end: '2026-09-30' }
  it('dateToX', () => {
    expect(dateToX('2026-08-01', range, 'day')).toBe(0)
    expect(dateToX('2026-08-11', range, 'day')).toBe(10 * PX_PER_DAY.day)
    expect(dateToX('2026-08-11', range, 'month')).toBe(10 * PX_PER_DAY.month)
  })
  it('xToDate arrondit au jour inférieur', () => {
    expect(xToDate(39, range, 'day')).toBe('2026-08-01')
    expect(xToDate(40, range, 'day')).toBe('2026-08-02')
  })
  it('pxToDays arrondit au plus proche', () => {
    expect(pxToDays(59, 'day')).toBe(1)
    expect(pxToDays(61, 'day')).toBe(2)
    expect(pxToDays(-25, 'day')).toBe(-1)
  })
  it('pxToDays arrondit symétriquement sur la demi-colonne', () => {
    // Demi-colonne = 20px en zoom day (40px/jour)
    // L'arrondi doit être symétrique : +20 => 1, -20 => -1
    expect(pxToDays(20, 'day')).toBe(1)
    expect(pxToDays(-20, 'day')).toBe(-1)
    // Juste avant : 19 et -19 => 0
    expect(pxToDays(19, 'day')).toBe(0)
    expect(pxToDays(-19, 'day')).toBe(0)
    // Autres zooms
    expect(pxToDays(6, 'week')).toBe(1) // demi-colonne = 6px (12px/jour)
    expect(pxToDays(-6, 'week')).toBe(-1)
    expect(pxToDays(2, 'month')).toBe(1) // demi-colonne = 2px (4px/jour)
    expect(pxToDays(-2, 'month')).toBe(-1)
  })
  it('timelineWidth est inclusive', () => {
    expect(timelineWidth({ start: '2026-09-01', end: '2026-09-03' }, 'day')).toBe(3 * 40)
  })
  it('barRect', () => {
    const rect = barRect({ startDate: '2026-08-03', endDate: '2026-08-05' }, 2, range, 'day')
    expect(rect).toEqual({ x: 80, y: 2 * ROW_HEIGHT + BAR_INSET, width: 120, height: ROW_HEIGHT - 2 * BAR_INSET })
  })
})

describe('resizeHandleWidth', () => {
  it('vaut la pleine poignée dès que la barre est assez large', () => {
    expect(resizeHandleWidth(120)).toBe(RESIZE_HANDLE_PX)
    expect(resizeHandleWidth(4 * RESIZE_HANDLE_PX)).toBe(RESIZE_HANDLE_PX)
  })

  it('laisse toujours au moins la moitié de la barre pour la déplacer', () => {
    // Le défaut corrigé : deux poignées de 8 px sur une barre de 12 px (3 jours au zoom mois)
    // ne laissaient aucun pixel de déplacement.
    for (const width of [4, 8, 12, 16, 24, 36, 120]) {
      expect(2 * resizeHandleWidth(width)).toBeLessThanOrEqual(width / 2)
    }
  })

  it('ne renvoie jamais de largeur négative', () => {
    expect(resizeHandleWidth(0)).toBe(0)
    expect(resizeHandleWidth(-10)).toBe(0)
  })
})

describe('extendRangeToWidth', () => {
  // Plage par défaut d'un projet neuf : aujourd'hui ± 30 jours, soit 61 jours.
  const range = computeRange([], today)
  // Timeline visible sur un écran de 1280 : 1280 − 300 de sidebar.
  const VISIBLE = 1280 - SIDEBAR_WIDTH

  it.each<[Zoom, number]>([['day', 40], ['week', 12], ['month', 4]])(
    'couvre au moins la largeur visible au zoom %s',
    (zoom) => {
      const extended = extendRangeToWidth(range, zoom, VISIBLE)
      expect(timelineWidth(extended, zoom)).toBeGreaterThanOrEqual(VISIBLE)
    },
  )

  it('n\'étend que la FIN : le début ne bouge jamais', () => {
    // Le début est l'origine de `dateToX` : le décaler déplacerait toutes les barres,
    // le recentrage initial et la géométrie du glisser-déposer.
    for (const zoom of ['day', 'week', 'month'] as Zoom[]) {
      const extended = extendRangeToWidth(range, zoom, 5000)
      expect(extended.start).toBe(range.start)
      expect(extended.end >= range.end).toBe(true)
      expect(dateToX(today, extended, zoom)).toBe(dateToX(today, range, zoom))
    }
  })

  it('ne raccourcit jamais une plage déjà plus large que l\'écran', () => {
    // 61 jours × 40 px = 2440 px au zoom jour, déjà bien au-delà des 980 visibles.
    expect(extendRangeToWidth(range, 'day', VISIBLE)).toEqual(range)
  })

  it('ne fait rien sans largeur mesurée (0, négatif, NaN)', () => {
    // La valeur par défaut de `computeLayout` est 0 : ce cas EST le comportement d'origine.
    expect(extendRangeToWidth(range, 'month', 0)).toEqual(range)
    expect(extendRangeToWidth(range, 'month', -500)).toEqual(range)
    expect(extendRangeToWidth(range, 'month', Number.NaN)).toEqual(range)
  })

  it('étend au jour près, sans excédent d\'un jour entier', () => {
    // 980 / 4 = 245 jours exactement au zoom mois : ni 244 (trop court) ni 246 (excédent).
    const extended = extendRangeToWidth(range, 'month', VISIBLE)
    expect(timelineWidth(extended, 'month')).toBe(980)
    // 980 / 12 = 81,67 → 82 jours au zoom semaine, soit 984 px : le premier multiple qui couvre.
    expect(timelineWidth(extendRangeToWidth(range, 'week', VISIBLE), 'week')).toBe(984)
  })
})

describe('initialScrollLeft', () => {
  it('laisse un quart de la largeur visible de contexte à gauche d\'aujourd\'hui', () => {
    // 1280 px de conteneur, 300 de sidebar collante => 980 visibles, quart = 245.
    expect(initialScrollLeft(1200, 1280)).toBe(1200 - 245)
  })
  it('place réellement aujourd\'hui dans la partie visible', () => {
    const todayX = 1200
    const left = initialScrollLeft(todayX, 1280)
    // Abscisse d'aujourd'hui À L'ÉCRAN : la sidebar masque les SIDEBAR_WIDTH premiers pixels.
    const onScreen = SIDEBAR_WIDTH + todayX - left
    expect(onScreen).toBeGreaterThan(SIDEBAR_WIDTH)
    expect(onScreen).toBeLessThan(1280)
  })
  it('ne défile pas avant le début de la plage', () => {
    expect(initialScrollLeft(100, 1280)).toBe(0)
    expect(initialScrollLeft(0, 1280)).toBe(0)
  })
  it('reste borné quand le conteneur est plus étroit que la sidebar', () => {
    expect(initialScrollLeft(1200, 200)).toBe(1200)
  })
})

describe('en-têtes', () => {
  const range = { start: '2026-08-25', end: '2026-09-05' }
  it('dayColumns marque weekends et aujourd\'hui', () => {
    const cols = dayColumns(range, 'day', today)
    expect(cols).toHaveLength(12)
    expect(cols.find((c) => c.date === '2026-08-29')?.isWeekend).toBe(true)
    expect(cols.find((c) => c.date === today)?.isToday).toBe(true)
  })
  it('monthCells découpe par mois avec libellé français', () => {
    const cells = monthCells(range, 'day')
    expect(cells.map((c) => c.label)).toEqual(['août 2026', 'septembre 2026'])
    expect(cells[0].width).toBe(7 * 40)
    expect(cells[1].x).toBe(7 * 40)
  })
  it('subCells : jours en zoom jour, semaines ISO sinon', () => {
    expect(subCells(range, 'day')).toHaveLength(12)
    const weeks = subCells(range, 'week')
    expect(weeks.map((w) => w.label)).toEqual(['S35', 'S36'])
  })
})

describe('arrowPath', () => {
  it('trace en angles droits vers une cible à droite', () => {
    const from = { x: 0, y: 8, width: 80, height: 28 }
    const to = { x: 160, y: 52, width: 40, height: 28 }
    expect(arrowPath(from, to)).toBe('M80,22 H90 V66 H160')
  })
  it('contourne quand la cible commence avant la fin de la source', () => {
    const from = { x: 0, y: 8, width: 200, height: 28 }
    const to = { x: 100, y: 52, width: 40, height: 28 }
    // Le détour passe sous la source, à `BAR_INSET` de son bord bas : entre deux lignes.
    expect(arrowPath(from, to)).toBe(`M200,22 H210 V${8 + 28 + BAR_INSET} H90 V66 H100`)
  })
  it('trace vers une cible remontante sans chevauchement', () => {
    // Ligne 0 : y=8, ligne 1 : y=52 (au-dessus)
    const from = { x: 0, y: 52, width: 80, height: 28 } // ligne 1
    const to = { x: 160, y: 8, width: 40, height: 28 } // ligne 0 (au-dessus)
    // Espace horizontal libre : direct
    const path = arrowPath(from, to)
    expect(path).toBe('M80,66 H90 V22 H160')
    // Vérifie que le détour ne croise pas les deux barres
    verifyPathNoIntersection(path, from, to)
  })
  it('contourne une cible remontante avec chevauchement horizontal', () => {
    // Ligne 0 : y=8, ligne 1 : y=52
    const from = { x: 0, y: 52, width: 200, height: 28 } // ligne 1, étendue [0, 200]
    const to = { x: 100, y: 8, width: 40, height: 28 } // ligne 0, étendue [100, 140]
    // Chevauchement : ex=100, sx=200, donc ex-sx < 0 => contournement
    const path = arrowPath(from, to)
    // Le tracé ne doit pas traverser la plage y de l'une ou l'autre barre
    verifyPathNoIntersection(path, from, to)
  })
})

function verifyPathNoIntersection(path: string, from: { x: number; y: number; width: number; height: number }, to: { x: number; y: number; width: number; height: number }) {
  // Parse le chemin SVG pour vérifier que les segments verticaux ne croisent pas les barres
  // Format : M sx,sy H sx+stub V midY H ex-stub V ey H ex (ou direct M sx,sy H sx+stub V ey H ex)
  const parts = path.match(/M[\d.]+,[\d.]+|H[\d.]+|V[\d.]+/g) || []

  // Extraire les coordonnées clés
  let currentX = from.x + from.width // M sx,sy
  let currentY = from.y + from.height / 2

  const fromYMin = from.y
  const fromYMax = from.y + from.height
  const toYMin = to.y
  const toYMax = to.y + to.height

  for (const part of parts) {
    if (part.startsWith('H')) {
      currentX = parseFloat(part.substring(1))
    } else if (part.startsWith('V')) {
      const newY = parseFloat(part.substring(1))
      // Si c'est un segment vertical, vérifie qu'il ne croise pas les barres
      const minY = Math.min(currentY, newY)
      const maxY = Math.max(currentY, newY)

      // Ne doit pas croiser la barre source à son abscisse
      if (currentX >= from.x && currentX <= from.x + from.width) {
        expect(minY >= fromYMax || maxY <= fromYMin).toBe(true)
      }

      // Ne doit pas croiser la barre cible à son abscisse
      if (currentX >= to.x && currentX <= to.x + to.width) {
        expect(minY >= toYMax || maxY <= toYMin).toBe(true)
      }

      currentY = newY
    }
  }
}

describe('sidebarWidthFor', () => {
  it('garde la largeur de bureau tant que le conteneur n’est pas mesuré ou est large', () => {
    expect(sidebarWidthFor(null)).toBe(SIDEBAR_WIDTH)
    expect(sidebarWidthFor(1280)).toBe(SIDEBAR_WIDTH)
    expect(sidebarWidthFor(COMPACT_BREAKPOINT)).toBe(SIDEBAR_WIDTH)
  })
  it('se resserre sous le seuil compact, un peu sous la moitié de l’écran', () => {
    const w = sidebarWidthFor(390)
    expect(w).toBeLessThan(390 / 2)
    expect(w).toBeGreaterThanOrEqual(SIDEBAR_MIN_WIDTH)
    // Il reste plus de la moitié de l'écran pour la timeline.
    expect(390 - w).toBeGreaterThan(195)
  })
  it('ne descend jamais sous le plancher lisible', () => {
    expect(sidebarWidthFor(200)).toBe(SIDEBAR_MIN_WIDTH)
  })
})

describe('initialScrollLeft avec une sidebar compacte', () => {
  it('mesure le quart de contexte sur la largeur réellement visible', () => {
    // 390 de conteneur, 176 de sidebar => 214 visibles, quart = 53,5.
    expect(initialScrollLeft(1200, 390, 176)).toBe(1200 - 53.5)
  })
})

describe('defilementVersBarre', () => {
  it('ne bouge pas si la barre est déjà entièrement à l’écran', () => {
    expect(defilementVersBarre(500, 600, 400, 300)).toBeNull()
  })
  it('amène une barre hors champ à droite au quart gauche de la frise', () => {
    expect(defilementVersBarre(1200, 1300, 0, 400)).toBe(1100)
  })
  it('revient en arrière pour une barre passée, sans jamais descendre sous zéro', () => {
    expect(defilementVersBarre(40, 120, 900, 400)).toBe(0)
  })
  it('une barre plus large que l’écran se cale sur son début', () => {
    expect(defilementVersBarre(300, 2000, 300, 400)).toBe(200)
  })
})

describe('ancre de vue au changement de zoom', () => {
  const range = { start: '2027-01-01', end: '2027-12-31' }

  it('relève le jour sous le milieu de la frise visible', () => {
    // 400 px défilés + 200 de demi-largeur, à 40 px le jour : 15 jours pile.
    expect(ancreDeVue(400, 400, range, 'day')).toEqual({ date: '2027-01-16', fraction: 0 })
    expect(ancreDeVue(420, 400, range, 'day')).toEqual({ date: '2027-01-16', fraction: 0.5 })
  })

  it('garde la même date au centre en passant de Jour à Mois puis à Semaine', () => {
    const ancre = ancreDeVue(4000, 600, range, 'day')
    const mois = defilementPourAncre(ancre, 600, range, 'month')
    expect(ancreDeVue(mois, 600, range, 'month').date).toBe(ancre.date)
    const semaine = defilementPourAncre(ancre, 600, range, 'week')
    expect(ancreDeVue(semaine, 600, range, 'week').date).toBe(ancre.date)
  })

  it('ne défile jamais avant le début de la plage', () => {
    expect(defilementPourAncre({ date: '2027-01-02', fraction: 0 }, 800, range, 'month')).toBe(0)
  })
})
