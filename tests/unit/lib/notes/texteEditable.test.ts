import { describe, expect, it } from 'vitest'
import {
  auDebutDeLigne,
  couperAuRetour,
  formeDe,
  lignesDuChoix,
  lireTexte,
  memeCouleur,
  normaliser,
  poserForme,
  raccourciDeLigne,
  remplir,
  renumeroter,
  stylesDuChoix,
  texteAvant,
} from '@/lib/notes/texteEditable'

/** Un champ éditable tel que le navigateur l'a laissé. */
function champ(html: string): HTMLDivElement {
  const div = document.createElement('div')
  div.innerHTML = html
  return div
}

const plage = (debut: Node, d: number, fin: Node, f: number) => {
  const r = document.createRange()
  r.setStart(debut, d)
  r.setEnd(fin, f)
  return r
}

describe('lireTexte', () => {
  it('lit un texte d’une ligne', () => {
    expect(lireTexte(champ('Code du wifi'))).toBe('Code du wifi')
  })

  it('une ligne par bloc, comme l’écrivent Chrome et Safari', () => {
    expect(lireTexte(champ('Wifi<div>Code</div><div><br></div><div>Fin</div>'))).toBe('Wifi\nCode\n\nFin')
  })

  it('les <br> de Firefox, le dernier ne comptant pas', () => {
    expect(lireTexte(champ('Wifi<br>Code<br><br>Fin<br>'))).toBe('Wifi\nCode\n\nFin')
  })

  it('un <br> en fin de bloc ne fait pas de ligne de plus', () => {
    expect(lireTexte(champ('<div>a<br></div><div>b</div>'))).toBe('a\nb')
    expect(lireTexte(champ('<div>a<br><br></div><div>b</div>'))).toBe('a\n\nb')
  })

  it('des blocs imbriqués', () => {
    expect(lireTexte(champ('<div><div>a</div><div>b</div></div><div>c</div>'))).toBe('a\nb\nc')
  })

  it('un retour à la ligne dans le texte (le champ garde les espaces)', () => {
    expect(lireTexte(champ('a\nb'))).toBe('a\nb')
  })

  it('le gras de <b>, de <strong> et du style', () => {
    expect(
      lireTexte(
        champ(
          '<b>a</b> <strong>b</strong> <span style="font-weight: bold">c</span> <span style="font-weight: 700">d</span>',
        ),
      ),
    ).toBe('**a** **b** **c** **d**')
  })

  it('du texte remis en normal au milieu du gras', () => {
    expect(lireTexte(champ('<b>avant <span style="font-weight: normal">pas</span> après</b>'))).toBe(
      '**avant** pas **après**',
    )
  })

  it('un gras sur deux lignes se ferme à chaque ligne', () => {
    expect(lireTexte(champ('<div><b>a</b></div><div><b>b</b></div>'))).toBe('**a**\n**b**')
    expect(lireTexte(champ('<b>a<br>b</b>'))).toBe('**a**\n**b**')
  })

  it('l’italique, le souligné et le barré, en balises ou en style', () => {
    expect(lireTexte(champ('<i>a</i> <em>b</em> <span style="font-style: italic">c</span>'))).toBe('_a_ _b_ _c_')
    expect(lireTexte(champ('<u>a</u> <span style="text-decoration: underline">b</span>'))).toBe('++a++ ++b++')
    expect(lireTexte(champ('<s>a</s> <strike>b</strike> <span style="text-decoration: line-through">c</span>'))).toBe(
      '~~a~~ ~~b~~ ~~c~~',
    )
    expect(lireTexte(champ('<u>a <span style="text-decoration: none">b</span></u>'))).toBe('++a++ b')
  })

  it('le rouge : une couleur autre que celle du texte, ou la marque du champ', () => {
    const couleurTexte = 'rgb(16, 36, 51)'
    expect(lireTexte(champ('<font color="red">a</font> <span data-rouge="">b</span>'), { couleurTexte })).toBe(
      '!!a!! !!b!!',
    )
    expect(lireTexte(champ('<span style="color: rgb(198, 47, 47)">a</span>'), { couleurTexte })).toBe('!!a!!')
    // Remis à la couleur du texte : plus rouge.
    expect(
      lireTexte(champ('<span data-rouge="">a <span style="color: rgb(16, 36, 51)">b</span></span>'), { couleurTexte }),
    ).toBe('!!a!! b')
  })

  it('les styles se combinent', () => {
    expect(lireTexte(champ('<span data-rouge=""><b><i>vite</i></b></span>'))).toBe('!!**_vite_**!!')
  })

  it('les espaces du navigateur : insécables remplacées, de largeur nulle retirées', () => {
    expect(lireTexte(champ('a&nbsp;b​c'))).toBe('a bc')
  })

  it('un champ vide', () => {
    expect(lireTexte(champ(''))).toBe('')
    expect(lireTexte(champ('<br>'))).toBe('')
    expect(lireTexte(champ('<div><br></div>'))).toBe('')
  })

  it('ce qui n’est pas du texte ne compte pas', () => {
    expect(lireTexte(champ('a<img src="x.png">b'))).toBe('ab')
  })

  it('les lignes de liste, de case et de titre', () => {
    const html = [
      '<div data-bloc="puce">Pain</div>',
      '<div data-bloc="puce" data-niveau="1">Complet</div>',
      '<div data-bloc="numero" data-numero="1">Un</div>',
      '<div data-bloc="numero" data-numero="2">Deux</div>',
      '<div data-bloc="case" data-coche="">Billets</div>',
      '<div data-bloc="case">Passeport</div>',
      '<div data-bloc="titre">Lundi</div>',
      '<div data-bloc="intertitre">Matin</div>',
    ].join('')
    expect(lireTexte(champ(html))).toBe(
      '- Pain\n  - Complet\n1. Un\n2. Deux\n- [x] Billets\n- [ ] Passeport\n# Lundi\n## Matin',
    )
  })

  it('un élément vide garde sa marque, sans espace au bout', () => {
    expect(lireTexte(champ('<div data-bloc="puce">a</div><div data-bloc="puce"><br></div>'))).toBe('- a\n-')
    expect(lireTexte(champ('<div data-bloc="case"><br></div>'))).toBe('- [ ]')
  })

  it('un bloc imbriqué hérite de la ligne qui le porte', () => {
    expect(lireTexte(champ('<div data-bloc="puce"><div>a</div></div>'))).toBe('- a')
  })

  it('les listes et titres d’ailleurs (<li>, <h1>, <h2>)', () => {
    expect(lireTexte(champ('<h1>Titre</h1><h2>Sous</h2><ul><li>a</li><li>b</li></ul>'))).toBe(
      '# Titre\n## Sous\n- a\n- b',
    )
  })
})

describe('remplir', () => {
  it('une ligne par bloc, le gras en <b>, une ligne vide garde sa place', () => {
    const div = champ('')
    remplir(div, 'Wifi : **inka**\n\nFin')
    expect(div.innerHTML).toBe('<div>Wifi : <b>inka</b></div><div><br></div><div>Fin</div>')
  })

  it('les styles en balises, le rouge marqué', () => {
    const div = champ('')
    remplir(div, '!!**_vite_**!! ++u++ ~~s~~')
    expect(div.innerHTML).toBe(
      '<div><span data-rouge=""><b><i>vite</i></b></span> <u>u</u> <s>s</s></div>',
    )
  })

  it('la forme d’une ligne en attributs, les numéros recomptés', () => {
    const div = champ('')
    remplir(div, '# Courses\n- [x] Pain\n  - Complet\n5. Lait\n9. Œufs')
    expect(div.innerHTML).toBe(
      [
        '<div data-bloc="titre">Courses</div>',
        '<div data-bloc="case" data-coche="">Pain</div>',
        '<div data-bloc="puce" data-niveau="1">Complet</div>',
        '<div data-bloc="numero" data-numero="5">Lait</div>',
        '<div data-bloc="numero" data-numero="6">Œufs</div>',
      ].join(''),
    )
  })

  it('un texte vide laisse le champ vide', () => {
    const div = champ('ancien')
    remplir(div, '')
    expect(div.innerHTML).toBe('')
  })

  it('n’interprète jamais le texte comme du HTML', () => {
    const div = champ('')
    remplir(div, '<img src=x onerror=alert(1)> **<i>a</i>**')
    expect(div.querySelector('img, i')).toBeNull()
    expect(lireTexte(div)).toBe('<img src=x onerror=alert(1)> **<i>a</i>**')
  })

  it('aller-retour : ce qui est rempli se relit à l’identique', () => {
    for (const texte of [
      'Wifi : **inka2026**',
      'À voir :\n- **Cerro Alegre**\n- https://sebastiana.cl\n\nDîner tôt',
      'a\n\n\nb',
      '\nb',
      'a\n',
      '** pas du gras**',
      '# Lundi\n## Matin\n1. Marché\n2. _Musée_\n  - [ ] Billets\n  - [x] ~~Plan~~\n    - !!vite!!',
      'mot_de_passe : ++abc++',
    ]) {
      const div = champ('')
      remplir(div, texte)
      expect(lireTexte(div)).toBe(texte)
    }
  })
})

describe('les lignes du champ', () => {
  it('lit et pose la forme d’une ligne', () => {
    const div = champ('<div>Pain</div>')
    const ligne = div.firstElementChild as HTMLElement
    expect(formeDe(ligne)).toEqual({ bloc: 'paragraphe', niveau: 0, coche: false })
    poserForme(ligne, { bloc: 'case', niveau: 2, coche: true })
    expect(ligne.outerHTML).toBe('<div data-bloc="case" data-niveau="2" data-coche="">Pain</div>')
    poserForme(ligne, { bloc: 'paragraphe', niveau: 0, coche: false })
    expect(ligne.outerHTML).toBe('<div>Pain</div>')
  })

  it('recompte les numéros par cran, une suite coupée repartant de 1', () => {
    const div = champ(
      [
        '<div data-bloc="numero" data-numero="1">a</div>',
        '<div data-bloc="numero" data-numero="1">b</div>',
        '<div data-bloc="numero" data-niveau="1" data-numero="7">b1</div>',
        '<div data-bloc="numero" data-niveau="1">b2</div>',
        '<div data-bloc="numero">c</div>',
        '<div>texte</div>',
        '<div data-bloc="numero">d</div>',
      ].join(''),
    )
    renumeroter(div)
    expect(Array.from(div.children).map((l) => (l as HTMLElement).dataset.numero ?? '')).toEqual([
      '1', '2', '7', '8', '3', '', '1',
    ])
  })

  it('range dans des lignes le texte laissé à la racine', () => {
    const div = champ('Wifi<div>Code</div>fin<b>!</b>')
    const premier = div.firstChild
    normaliser(div)
    expect(div.innerHTML).toBe('<div>Wifi</div><div>Code</div><div>fin<b>!</b></div>')
    // Le nœud de texte est déplacé, pas recréé.
    expect(div.firstElementChild?.firstChild).toBe(premier)
  })

  it('rend le choix là où il était', () => {
    const div = champ('Wifi')
    document.body.append(div)
    const texte = div.firstChild!
    const selection = document.getSelection()!
    selection.removeAllRanges()
    selection.addRange(plage(texte, 2, texte, 2))
    normaliser(div)
    expect(selection.getRangeAt(0).startContainer).toBe(texte)
    expect(selection.getRangeAt(0).startOffset).toBe(2)
    div.remove()
  })

  it('les lignes touchées par un choix', () => {
    const div = champ('<div>a</div><div>b</div><div>c</div>')
    const [a, , c] = Array.from(div.children)
    expect(lignesDuChoix(div, plage(a.firstChild!, 0, c.firstChild!, 1))).toHaveLength(3)
    expect(lignesDuChoix(div, plage(c.firstChild!, 1, c.firstChild!, 1))).toEqual([c])
  })

  it('sait si le curseur est en début de ligne, et ce qui le précède', () => {
    const div = champ('<div data-bloc="puce"><b>Pa</b>in</div>')
    const ligne = div.firstElementChild as HTMLElement
    const b = ligne.querySelector('b')!.firstChild!
    const fin = ligne.lastChild!
    expect(auDebutDeLigne(ligne, plage(b, 0, b, 0))).toBe(true)
    expect(auDebutDeLigne(ligne, plage(fin, 1, fin, 1))).toBe(false)
    expect(texteAvant(ligne, plage(fin, 1, fin, 1))).toBe('Pai')
  })
})

describe('couperAuRetour', () => {
  it('coupe la ligne au « \\n » qui précède le curseur, en gardant sa forme', () => {
    const racine = champ('<div data-bloc="puce" data-niveau="1"><b>Pain</b>\nLait</div>')
    // La sélection du document ne prend qu'une plage du document.
    document.body.append(racine)
    const ligne = racine.firstChild as HTMLElement
    const texte = ligne.lastChild!
    const neuve = couperAuRetour(ligne, plage(texte, 1, texte, 1))
    expect(racine.innerHTML).toBe(
      '<div data-bloc="puce" data-niveau="1"><b>Pain</b></div><div data-bloc="puce" data-niveau="1">Lait</div>',
    )
    expect(neuve).toBe(racine.lastChild)
    expect(document.getSelection()!.getRangeAt(0).startContainer).toBe(neuve)
    racine.remove()
  })

  it('coupe au `<br>` d’un Maj-Entrée, et cale une ligne neuve vide', () => {
    const racine = champ('<div data-bloc="case">Billets<br><br></div>')
    const ligne = racine.firstChild as HTMLElement
    couperAuRetour(ligne, plage(ligne, 2, ligne, 2))
    expect(racine.innerHTML).toBe('<div data-bloc="case">Billets</div><div data-bloc="case"><br></div>')
    expect(lireTexte(racine)).toBe('- [ ] Billets\n- [ ]')
  })

  it('ne fait rien sans retour juste avant le curseur', () => {
    const racine = champ('<div>Pain\nLait</div>')
    const texte = racine.firstChild!.firstChild!
    expect(couperAuRetour(racine.firstChild as HTMLElement, plage(texte, 2, texte, 2))).toBeNull()
    expect(racine.innerHTML).toBe('<div>Pain\nLait</div>')
  })
})

describe('raccourciDeLigne', () => {
  it('reconnaît les débuts de ligne tapés, espace comprise', () => {
    expect(raccourciDeLigne('- ')).toEqual({ forme: { bloc: 'puce', niveau: 0, coche: false }, numero: 0 })
    expect(raccourciDeLigne('* ')?.forme.bloc).toBe('puce')
    expect(raccourciDeLigne('1. ')).toEqual({ forme: { bloc: 'numero', niveau: 0, coche: false }, numero: 1 })
    expect(raccourciDeLigne('3) ')?.numero).toBe(3)
    expect(raccourciDeLigne('[] ')?.forme.bloc).toBe('case')
    expect(raccourciDeLigne('- [ ] ')?.forme.bloc).toBe('case')
    expect(raccourciDeLigne('# ')?.forme.bloc).toBe('titre')
    expect(raccourciDeLigne('## ')?.forme.bloc).toBe('intertitre')
  })

  it('ne réagit qu’à la marque seule suivie de l’espace', () => {
    expect(raccourciDeLigne('-')).toBeNull()
    expect(raccourciDeLigne('Prix - ')).toBeNull()
    expect(raccourciDeLigne('- a')).toBeNull()
    expect(raccourciDeLigne('#tag ')).toBeNull()
  })
})

describe('stylesDuChoix', () => {
  it('les styles que tout le choix porte', () => {
    const div = champ('<div>Départ <b><i>7 h</i></b></div>')
    const avant = div.firstChild!.firstChild!
    const heure = div.querySelector('i')!.firstChild!
    expect(stylesDuChoix(div, plage(heure, 0, heure, 3))).toEqual({ gras: true, italique: true })
    expect(stylesDuChoix(div, plage(avant, 2, heure, 3))).toEqual({})
  })

  it('sans choix, les styles là où est le curseur', () => {
    const div = champ('a<b>b</b><span style="font-weight: normal">c</span>')
    const b = div.querySelector('b')!.firstChild!
    expect(stylesDuChoix(div, plage(b, 1, b, 1))).toEqual({ gras: true })
    expect(stylesDuChoix(div, plage(div.firstChild!, 1, div.firstChild!, 1))).toEqual({})
  })
})

describe('memeCouleur', () => {
  it('compare l’hexadécimal et le rgb', () => {
    expect(memeCouleur(`${'#'}c62f2f`, 'rgb(198, 47, 47)')).toBe(true)
    expect(memeCouleur(`${'#'}fff`, 'rgba(255, 255, 255, 1)')).toBe(true)
    expect(memeCouleur('rgb(1, 2, 3)', 'rgb(1, 2, 4)')).toBe(false)
    expect(memeCouleur('', 'rgb(1, 2, 3)')).toBe(false)
  })
})
