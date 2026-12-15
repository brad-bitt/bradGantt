import { avecAttente, commencerAttente, useAttente, versAutrePage, DELAI_ATTENTE_MS } from '@/lib/ui/attente'

const messages = () => useAttente.getState().attentes.map((a) => a.message)

describe('attente', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useAttente.setState({ attentes: [] })
  })
  afterEach(() => vi.useRealTimers())

  it('ne montre rien pour un travail rapide', async () => {
    let fini: () => void = () => {}
    const p = avecAttente('Préparation…', () => new Promise<void>((r) => { fini = r }))
    vi.advanceTimersByTime(DELAI_ATTENTE_MS - 50)
    fini()
    await p
    vi.advanceTimersByTime(1000)
    expect(messages()).toEqual([])
  })

  it('annonce un travail qui dure, puis le retire', async () => {
    let fini: () => void = () => {}
    const p = avecAttente('Préparation de la présentation…', () => new Promise<void>((r) => { fini = r }))
    vi.advanceTimersByTime(DELAI_ATTENTE_MS)
    expect(messages()).toEqual(['Préparation de la présentation…'])
    fini()
    await p
    expect(messages()).toEqual([])
  })

  it('retire aussi l’attente quand le travail échoue', async () => {
    const p = avecAttente('Import…', async () => { vi.advanceTimersByTime(DELAI_ATTENTE_MS); throw new Error('non') })
    await expect(p).rejects.toThrow('non')
    expect(messages()).toEqual([])
  })

  it('appelle le travail tout de suite, dans le geste', () => {
    const travail = vi.fn(async () => {})
    void avecAttente('…', travail)
    expect(travail).toHaveBeenCalledTimes(1)
  })

  it('montre la dernière attente ouverte, et terminer deux fois ne fait rien', () => {
    const a = commencerAttente('A')
    const b = commencerAttente('B')
    vi.advanceTimersByTime(DELAI_ATTENTE_MS)
    expect(messages()).toEqual(['A', 'B'])
    b(); b()
    expect(messages()).toEqual(['A'])
    a()
    expect(messages()).toEqual([])
  })
})

describe('versAutrePage', () => {
  const ici = 'https://brad-gantt.vercel.app/projects?filtre=fini'
  it('suit un lien vers une autre page de l’appli', () => {
    expect(versAutrePage({ href: '/projects/abc' }, ici)).toBe(true)
    expect(versAutrePage({ href: '/projects' }, ici)).toBe(true) // autre recherche
  })
  it('ignore la page actuelle, une ancre, un autre site, un téléchargement, un nouvel onglet', () => {
    expect(versAutrePage({ href: '/projects?filtre=fini' }, ici)).toBe(false)
    expect(versAutrePage({ href: '#haut' }, ici)).toBe(false)
    expect(versAutrePage({ href: 'https://exemple.org/' }, ici)).toBe(false)
    expect(versAutrePage({ href: 'blob:https://brad-gantt.vercel.app/1234' }, ici)).toBe(false)
    expect(versAutrePage({ href: '/x.ics', download: true }, ici)).toBe(false)
    expect(versAutrePage({ href: '/projects/abc', target: '_blank' }, ici)).toBe(false)
    expect(versAutrePage({ href: 'mailto:a@b.c' }, ici)).toBe(false)
  })
  it('ignore un clic avec une touche ou un autre bouton', () => {
    expect(versAutrePage({ href: '/projects/abc' }, ici, { meta: true })).toBe(false)
    expect(versAutrePage({ href: '/projects/abc' }, ici, { bouton: 1 })).toBe(false)
  })
})
