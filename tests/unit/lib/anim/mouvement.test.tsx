import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import { animerChangement, effacer, mouvementPermis } from '@/lib/anim/mouvement'
import { ganttStructurel, ticketsStructurel } from '@/lib/anim/structure'
import { makeTask } from '../gantt/fixtures'

/** Un vrai navigateur, à peu près : `Element.animate`, `matchMedia`, et des boîtes qui dépendent du rang. */
function simulerNavigateur(reduit = false) {
  const anims: { el: Element; images: Keyframe[] }[] = []
  const animate = vi.fn(function (this: Element, images: Keyframe[]) {
    anims.push({ el: this, images })
    return { finished: Promise.resolve(), onfinish: null, oncancel: null, cancel() {} } as unknown as Animation
  })
  Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true, writable: true })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduit && q.includes('reduce') }))
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const rang = Array.from(this.parentElement?.children ?? []).indexOf(this)
    return { left: 0, top: rang * 40, right: 200, bottom: rang * 40 + 40, width: 200, height: 40, x: 0, y: rang * 40, toJSON() {} } as DOMRect
  })
  return anims
}

function Liste({ initiale }: { initiale: string[] }) {
  const [ids, setIds] = useState(initiale)
  ;(globalThis as unknown as { poser: (v: string[]) => void }).poser = setIds
  return <ul>{ids.map((id) => <li key={id} data-row-task-id={id}>{id}</li>)}</ul>
}
const poser = (v: string[]) => (globalThis as unknown as { poser: (v: string[]) => void }).poser(v)

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (Element.prototype as unknown as { animate?: unknown }).animate
})

describe('mouvement', () => {
  it('hors d\'un vrai navigateur (jsdom), rien ne bouge et la modification s\'applique', () => {
    expect(mouvementPermis()).toBe(false)
    render(<Liste initiale={['a', 'b']} />)
    act(() => animerChangement(() => poser(['b'])))
    expect(screen.queryByText('a')).toBeNull()
  })

  it('un téléphone qui réduit les animations ne voit rien bouger', () => {
    const anims = simulerNavigateur(true)
    expect(mouvementPermis()).toBe(false)
    render(<Liste initiale={['a', 'b']} />)
    act(() => animerChangement(() => poser(['b', 'c'])))
    expect(anims).toEqual([])
  })

  it('ce qui arrive glisse en place, ce qui monte d\'un rang se déplace', () => {
    const anims = simulerNavigateur()
    render(<Liste initiale={['a', 'b']} />)
    act(() => animerChangement(() => poser(['b', 'c'])))
    const de = (id: string) => anims.find((x) => (x.el as HTMLElement).textContent === id)
    // « b » passe du rang 1 au rang 0 : il part de 40 px plus bas.
    expect(de('b')?.images[0]).toEqual({ transform: 'translate(0px, 40px)' })
    // « c » arrive.
    expect(de('c')?.images[0]).toMatchObject({ opacity: 0 })
  })

  it('ce qui part est reposé un instant à sa place, sans repère, le temps de s\'effacer', () => {
    const anims = simulerNavigateur()
    render(<Liste initiale={['a', 'b']} />)
    act(() => animerChangement(() => poser(['b'])))
    const sortie = anims.find((x) => (x.el as HTMLElement).textContent === 'a')
    expect(sortie?.images.at(-1)).toMatchObject({ opacity: 0 })
    const fantome = sortie!.el as HTMLElement
    expect(fantome.isConnected).toBe(true)
    expect(fantome.hasAttribute('data-row-task-id')).toBe(false)
    expect(fantome.getAttribute('aria-hidden')).toBe('true')
    expect(fantome.style.position).toBe('absolute')
  })

  it('effacer rend une promesse, même sans mouvement', async () => {
    await expect(effacer(document.createElement('div'))).resolves.toBeUndefined()
    await expect(effacer(null)).resolves.toBeUndefined()
  })
})

describe('ce qui s\'anime', () => {
  it('Gantt : arrivée, départ, rang, repli et changement de groupe — pas un déplacement de dates', () => {
    expect(ganttStructurel([{ type: 'task.created', task: makeTask() }])).toBe(true)
    expect(ganttStructurel([{ type: 'task.deleted', taskId: 'x' }])).toBe(true)
    expect(ganttStructurel([{ type: 'tasks.reordered', order: [] }])).toBe(true)
    expect(ganttStructurel([{ type: 'task.updated', taskId: 'x', patch: { collapsed: true } }])).toBe(true)
    expect(ganttStructurel([{ type: 'task.updated', taskId: 'x', patch: { parentId: 'g' } }])).toBe(true)
    expect(ganttStructurel([{ type: 'task.updated', taskId: 'x', patch: { startDate: '2026-12-20', endDate: '2026-12-22' } }])).toBe(false)
  })

  it('Tickets : arrivée, départ et changement de colonne — pas un titre corrigé', () => {
    expect(ticketsStructurel([{ type: 'ticket.deleted', ticketId: 'x' }])).toBe(true)
    expect(ticketsStructurel([{ type: 'ticket.updated', ticketId: 'x', patch: { status: 'done' } }])).toBe(true)
    expect(ticketsStructurel([{ type: 'ticket.updated', ticketId: 'x', patch: { title: 'Autre' } }])).toBe(false)
  })
})

describe('mouvement : la ligne qu\'on vient d\'ajouter', () => {
  it('va jusqu\'à elle si elle est sous le pli, et l\'allume d\'or', () => {
    const anims = simulerNavigateur()
    vi.stubGlobal('innerHeight', 60) // deux lignes visibles
    document.documentElement.style.setProperty('--color-accent-soft', 'gold')
    const defiler = vi.fn()
    vi.stubGlobal('scrollBy', defiler)
    render(<Liste initiale={['a', 'b']} />)
    act(() => animerChangement(() => poser(['a', 'b', 'c'])))
    // À la verticale seulement : la ligne finit à 120, l'écran à 60, plus 8 de marge.
    expect(defiler).toHaveBeenCalledWith({ top: 68, behavior: 'smooth' })
    const surlignage = anims.find((x) => (x.el as HTMLElement).textContent === 'c' && 'backgroundColor' in x.images[0])
    expect(surlignage?.images[0]).toEqual({ backgroundColor: 'gold' })
  })

  it('plusieurs lignes qui arrivent ensemble (un groupe déplié) ne font pas défiler', () => {
    simulerNavigateur()
    const defiler = vi.fn()
    vi.stubGlobal('scrollBy', defiler)
    render(<Liste initiale={['a']} />)
    act(() => animerChangement(() => poser(['a', 'b', 'c'])))
    expect(defiler).not.toHaveBeenCalled()
  })
})
