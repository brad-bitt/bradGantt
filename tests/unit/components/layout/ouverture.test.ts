import { OUVERTURE_BOOT_SCRIPT } from '@/components/layout/Chargement'

const lancer = () => new Function(OUVERTURE_BOOT_SCRIPT)()
const racine = document.documentElement

describe("script de l'écran d'ouverture", () => {
  beforeEach(() => {
    sessionStorage.clear()
    delete racine.dataset.ouvert
    racine.style.removeProperty('--ouverture-sx')
    racine.style.removeProperty('--ouverture-sy')
  })

  it("mesure l'écran à la première page de la session : le carré de 76 px le couvre, marge comprise", () => {
    lancer()
    expect(racine.dataset.ouvert).toBeUndefined()
    expect(racine.style.getPropertyValue('--ouverture-sx')).toBe(((window.innerWidth + 8) / 76).toFixed(3))
    expect(racine.style.getPropertyValue('--ouverture-sy')).toBe(((window.innerHeight + 8) / 76).toFixed(3))
    expect(sessionStorage.getItem('bradgantt-ouvert')).toBe('1')
  })

  it("se tait aux pages suivantes de la session, sans rien mesurer", () => {
    lancer()
    racine.style.removeProperty('--ouverture-sx')
    lancer()
    expect(racine.dataset.ouvert).toBe('1')
    expect(racine.style.getPropertyValue('--ouverture-sx')).toBe('')
  })
})
