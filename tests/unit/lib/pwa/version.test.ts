import { estNouvelle, saisieEnCours } from '@/lib/pwa/version'

describe('version de l’appli', () => {
  it('propose la mise à jour quand le serveur sert une autre version', () => {
    expect(estNouvelle('abc', 'def')).toBe(true)
    expect(estNouvelle('abc', 'abc')).toBe(false)
  })

  it('ne propose rien hors réseau ni en développement', () => {
    expect(estNouvelle('abc', null)).toBe(false)
    expect(estNouvelle('dev', 'def')).toBe(false)
    expect(estNouvelle('abc', 'dev')).toBe(false)
  })

  it('voit une saisie en cours : fenêtre ouverte ou champ actif', () => {
    document.body.innerHTML = '<input id="c" /><div id="d"></div>'
    expect(saisieEnCours()).toBe(false)
    ;(document.getElementById('c') as HTMLInputElement).focus()
    expect(saisieEnCours()).toBe(true)
    ;(document.activeElement as HTMLElement).blur()
    document.getElementById('d')!.setAttribute('role', 'dialog')
    expect(saisieEnCours()).toBe(true)
    document.body.innerHTML = ''
  })
})
