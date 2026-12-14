import { existsSync } from 'node:fs'
import manifest from '@/app/manifest'

describe('manifeste de l’application installée', () => {
  const m = manifest()

  it('s’installe en plein écran, ouvert sur les projets', () => {
    expect(m.display).toBe('standalone')
    expect(m.start_url).toBe('/projects')
    expect(m.name).toBe('BradGantt')
  })

  it('a les icônes 192 et 512, une découpable, et elles existent', () => {
    const icons = m.icons ?? []
    expect(icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(icons.some((i) => i.purpose === 'maskable')).toBe(true)
    for (const i of icons) expect(existsSync(`public${i.src}`), i.src).toBe(true)
    expect(existsSync('public/icons/badge-96.png')).toBe(true)
    expect(existsSync('public/sw.js')).toBe(true)
  })
})
