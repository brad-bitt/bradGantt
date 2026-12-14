import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { confirmer, repondre, useConfirmStore } from '@/lib/confirm/store'

describe('confirmer', () => {
  it('attend la réponse, puis referme la question', async () => {
    const oui = confirmer('Supprimer « A » ?')
    expect(useConfirmStore.getState().demande?.message).toBe('Supprimer « A » ?')
    repondre(true)
    await expect(oui).resolves.toBe(true)
    expect(useConfirmStore.getState().demande).toBeNull()
  })

  it('une nouvelle question vaut refus de la précédente', async () => {
    const premiere = confirmer('Première ?')
    const seconde = confirmer('Seconde ?')
    await expect(premiere).resolves.toBe(false)
    repondre(true)
    await expect(seconde).resolves.toBe(true)
  })

  // Dans l'appli installée sur un téléphone, la boîte du navigateur peut être ignorée sans un
  // mot : « Supprimer un projet » ne faisait alors plus rien.
  it('aucun écran n’appelle window.confirm, alert ni prompt', () => {
    const fautifs: string[] = []
    const parcourir = (dossier: string) => {
      for (const nom of readdirSync(dossier)) {
        const chemin = join(dossier, nom)
        if (statSync(chemin).isDirectory()) { parcourir(chemin); continue }
        if (!/\.tsx?$/.test(nom)) continue
        const code = readFileSync(chemin, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
        if (/(?:\bwindow\.|(?<![.\w]))(?:confirm|alert|prompt)\s*\((?!\)\s*:)/.test(code)) fautifs.push(chemin)
      }
    }
    for (const d of ['app', 'components', 'lib']) parcourir(d)
    expect(fautifs).toEqual([])
  })
})
