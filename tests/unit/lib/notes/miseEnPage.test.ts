import { describe, expect, it } from 'vitest'
import {
  basculerCase,
  ecrireLigne,
  lireLigne,
  miseEnPage,
  morceaux,
  nombreDeLignes,
  prefixe,
  sansMarques,
  segments,
} from '@/lib/notes/miseEnPage'

describe('miseEnPage', () => {
  it('garde les retours à la ligne d’un paragraphe', () => {
    expect(miseEnPage('Arriver tôt\nprendre le funiculaire')).toEqual([
      { type: 'paragraphe', lignes: ['Arriver tôt', 'prendre le funiculaire'] },
    ])
  })

  it('une ligne vide sépare deux paragraphes', () => {
    expect(miseEnPage('Matin\n\n\nSoir').map((b) => b.type)).toEqual(['paragraphe', 'paragraphe'])
  })

  it('les lignes qui commencent par « - », « • » ou « * » deviennent une liste à puces', () => {
    expect(miseEnPage('À voir :\n- Cerro Alegre\n-  La Sebastiana\n• Ascenseur\n* Plage')).toEqual([
      { type: 'paragraphe', lignes: ['À voir :'] },
      {
        type: 'liste',
        elements: [
          { genre: 'puce', niveau: 0, coche: false, texte: 'Cerro Alegre', ligne: 1, numero: 0 },
          { genre: 'puce', niveau: 0, coche: false, texte: 'La Sebastiana', ligne: 2, numero: 0 },
          { genre: 'puce', niveau: 0, coche: false, texte: 'Ascenseur', ligne: 3, numero: 0 },
          { genre: 'puce', niveau: 0, coche: false, texte: 'Plage', ligne: 4, numero: 0 },
        ],
      },
    ])
  })

  it('un tiret collé au mot n’est pas une puce', () => {
    expect(miseEnPage('-20 % au resto')[0].type).toBe('paragraphe')
  })

  it('« 1. » ou « 2) » ouvrent une liste numérotée, qui garde son premier numéro', () => {
    const [liste] = miseEnPage('3. Santiago\n4) Valparaíso')
    expect(liste).toMatchObject({
      type: 'liste',
      elements: [
        { genre: 'numero', texte: 'Santiago', numero: 3 },
        { genre: 'numero', texte: 'Valparaíso', numero: 4 },
      ],
    })
  })

  it('« - [ ] » et « - [x] » sont des cases, cochées ou non ; « [] » aussi', () => {
    const [liste] = miseEnPage('- [ ] Pain\n- [x] Lait\n[] Œufs\n[X] Café')
    expect(liste.type === 'liste' && liste.elements.map((e) => [e.genre, e.coche, e.texte, e.ligne])).toEqual([
      ['case', false, 'Pain', 0],
      ['case', true, 'Lait', 1],
      ['case', false, 'Œufs', 2],
      ['case', true, 'Café', 3],
    ])
  })

  it('deux espaces par cran de retrait, trois crans au plus, et une liste mêle ses genres', () => {
    const [liste] = miseEnPage('- Chili\n  - Santiago\n    1. Cerro\n          - [ ] Très loin')
    expect(liste.type === 'liste' && liste.elements.map((e) => [e.genre, e.niveau])).toEqual([
      ['puce', 0],
      ['puce', 1],
      ['numero', 2],
      ['case', 3],
    ])
  })

  it('« # » fait un titre, « ## » un intertitre', () => {
    expect(miseEnPage('# Courses\n## Au marché\n- Avocats')).toEqual([
      { type: 'titre', texte: 'Courses', ligne: 0 },
      { type: 'intertitre', texte: 'Au marché', ligne: 1 },
      { type: 'liste', elements: [{ genre: 'puce', niveau: 0, coche: false, texte: 'Avocats', ligne: 2, numero: 0 }] },
    ])
  })

  it('un mot-dièse n’est pas un titre', () => {
    expect(miseEnPage('#voyage au Chili')[0].type).toBe('paragraphe')
  })

  it('un élément ou un titre vides ne s’affichent pas', () => {
    expect(miseEnPage('- \n# \nTexte')).toEqual([{ type: 'paragraphe', lignes: ['Texte'] }])
  })

  it('une marque seule en fin de ligne est un élément vide, pas un tiret (une note rognée)', () => {
    expect(miseEnPage('- Pain\n-')).toEqual([
      { type: 'liste', elements: [{ genre: 'puce', niveau: 0, coche: false, texte: 'Pain', ligne: 0, numero: 0 }] },
    ])
    expect(lireLigne('- [ ]')).toEqual({ bloc: 'case', niveau: 0, coche: false, texte: '', numero: 0 })
    expect(lireLigne('3.')).toEqual({ bloc: 'numero', niveau: 0, coche: false, texte: '', numero: 3 })
    expect(lireLigne('#')).toEqual({ bloc: 'titre', niveau: 0, coche: false, texte: '', numero: 0 })
    expect(lireLigne('3.5 km').bloc).toBe('paragraphe')
    expect(lireLigne('--').bloc).toBe('paragraphe')
  })

  it('un texte vide ne rend rien', () => {
    expect(miseEnPage('  \n ')).toEqual([])
  })

  it('compte ses lignes, quel que soit le bloc', () => {
    expect(nombreDeLignes(miseEnPage('# Titre\nun\ndeux\n- a\n- b'))).toBe(5)
  })
})

describe('lireLigne et prefixe : la ligne telle que le champ l’écrit', () => {
  it('lit le genre, le cran et la case, et garde le texte tel quel', () => {
    expect(lireLigne('  - [x] Pain ')).toEqual({ bloc: 'case', niveau: 1, coche: true, texte: 'Pain ', numero: 0 })
    expect(lireLigne('- ')).toEqual({ bloc: 'puce', niveau: 0, coche: false, texte: '', numero: 0 })
    expect(lireLigne('12. Ici')).toEqual({ bloc: 'numero', niveau: 0, coche: false, texte: 'Ici', numero: 12 })
    expect(lireLigne('## Là')).toEqual({ bloc: 'intertitre', niveau: 0, coche: false, texte: 'Là', numero: 0 })
    expect(lireLigne('Simple')).toEqual({ bloc: 'paragraphe', niveau: 0, coche: false, texte: 'Simple', numero: 0 })
  })

  it('écrit le début d’une ligne', () => {
    expect(prefixe({ bloc: 'titre', niveau: 0, coche: false, numero: 0 })).toBe('# ')
    expect(prefixe({ bloc: 'intertitre', niveau: 0, coche: false, numero: 0 })).toBe('## ')
    expect(prefixe({ bloc: 'puce', niveau: 2, coche: false, numero: 0 })).toBe('    - ')
    expect(prefixe({ bloc: 'numero', niveau: 1, coche: false, numero: 3 })).toBe('  3. ')
    expect(prefixe({ bloc: 'case', niveau: 0, coche: true, numero: 0 })).toBe('- [x] ')
    expect(prefixe({ bloc: 'case', niveau: 0, coche: false, numero: 0 })).toBe('- [ ] ')
    expect(prefixe({ bloc: 'paragraphe', niveau: 0, coche: false, numero: 0 })).toBe('')
  })

  it('aller-retour d’une ligne de liste', () => {
    for (const l of ['- [ ] Pain', '    - Cerro', '  2. Ici', '# Courses', 'Texte']) {
      const lue = lireLigne(l)
      expect(prefixe(lue) + lue.texte).toBe(l)
    }
  })
})

describe('basculerCase', () => {
  it('coche ou décoche une seule ligne, sans rien changer d’autre', () => {
    const texte = '# Sac\n- [ ] Passeport\n  - [x] **Chargeur**\nFin'
    expect(basculerCase(texte, 1)).toBe('# Sac\n- [x] Passeport\n  - [x] **Chargeur**\nFin')
    expect(basculerCase(texte, 2)).toBe('# Sac\n- [ ] Passeport\n  - [ ] **Chargeur**\nFin')
  })

  it('une ligne qui n’est pas une case ne bouge pas', () => {
    expect(basculerCase('- Pain', 0)).toBe('- Pain')
    expect(basculerCase('a', 5)).toBe('a')
  })

  it('« [] » devient une vraie case cochée', () => {
    expect(basculerCase('[] Pain', 0)).toBe('[x] Pain')
  })
})

describe('segments', () => {
  it('rend les liens cliquables, sans la ponctuation qui les suit', () => {
    expect(segments('Réserver sur https://exemple.cl/resa. Puis www.cerro.cl, enfin.')).toEqual([
      { texte: 'Réserver sur ' },
      { texte: 'https://exemple.cl/resa', lien: 'https://exemple.cl/resa' },
      { texte: '. Puis ' },
      { texte: 'www.cerro.cl', lien: 'https://www.cerro.cl' },
      { texte: ', enfin.' },
    ])
  })

  it('garde une parenthèse qui appartient au lien', () => {
    expect(segments('(voir https://fr.wikipedia.org/wiki/Valparaíso_(Chili))')[1]).toEqual({
      texte: 'https://fr.wikipedia.org/wiki/Valparaíso_(Chili)',
      lien: 'https://fr.wikipedia.org/wiki/Valparaíso_(Chili)',
    })
  })

  it('un texte sans lien reste d’un seul tenant', () => {
    expect(segments('Code du wifi : Caleta2026')).toEqual([{ texte: 'Code du wifi : Caleta2026' }])
  })

  it('les marques d’une adresse web ne sont pas des styles', () => {
    expect(segments('voir https://ex.cl/_menu_ ici')).toEqual([
      { texte: 'voir ' },
      { texte: 'https://ex.cl/_menu_', lien: 'https://ex.cl/_menu_' },
      { texte: ' ici' },
    ])
  })
})

describe('le gras', () => {
  it('**mot** passe en gras, les étoiles disparaissent', () => {
    expect(segments('Réserver **avant 18 h** au comptoir')).toEqual([
      { texte: 'Réserver ' },
      { texte: 'avant 18 h', gras: true },
      { texte: ' au comptoir' },
    ])
  })

  it('un lien peut être en gras', () => {
    expect(segments('**https://resa.cl**')).toEqual([{ texte: 'https://resa.cl', lien: 'https://resa.cl', gras: true }])
  })

  it('des étoiles seules ou non fermées restent telles quelles', () => {
    expect(segments('5 ** étoiles')).toEqual([{ texte: '5 ** étoiles' }])
    expect(segments('**pas fermé')).toEqual([{ texte: '**pas fermé' }])
  })

  it('une puce peut commencer en gras', () => {
    expect(miseEnPage('- **Mercado** Central')).toMatchObject([
      { type: 'liste', elements: [{ genre: 'puce', texte: '**Mercado** Central' }] },
    ])
    expect(miseEnPage('**Matin** : funiculaire')[0].type).toBe('paragraphe')
  })
})

describe('les autres styles', () => {
  it('_italique_, ++souligné++, ~~barré~~ et !!rouge!!', () => {
    expect(morceaux('a _b_ ++c++ ~~d~~ !!e!!')).toEqual([
      { texte: 'a ' },
      { texte: 'b', italique: true },
      { texte: ' ' },
      { texte: 'c', souligne: true },
      { texte: ' ' },
      { texte: 'd', barre: true },
      { texte: ' ' },
      { texte: 'e', rouge: true },
    ])
  })

  it('les styles se combinent, dans n’importe quel ordre', () => {
    expect(morceaux('!!**Bus à _6 h_**!! demain')).toEqual([
      { texte: 'Bus à ', rouge: true, gras: true },
      { texte: '6 h', rouge: true, gras: true, italique: true },
      { texte: ' demain' },
    ])
  })

  it('un souligné tiré dans un mot n’est pas de l’italique', () => {
    expect(morceaux('Wifi : mot_de_passe_2026')).toEqual([{ texte: 'Wifi : mot_de_passe_2026' }])
    expect(morceaux('snake_case et _vrai_')).toEqual([{ texte: 'snake_case et ' }, { texte: 'vrai', italique: true }])
  })

  it('les points d’exclamation d’une phrase ne sont pas du rouge', () => {
    expect(morceaux('Génial !! Vraiment !!')).toEqual([{ texte: 'Génial !! Vraiment !!' }])
    expect(morceaux('C++ et C++')).toEqual([{ texte: 'C++ et C++' }])
  })
})

describe('ecrireLigne', () => {
  it('remet les étoiles, en laissant les espaces hors du gras', () => {
    expect(ecrireLigne([{ texte: 'Wifi :' }, { texte: ' inka2026 ', gras: true }, { texte: 'merci' }])).toBe(
      'Wifi : **inka2026** merci',
    )
  })

  it('deux morceaux du même style qui se suivent n’en font qu’un', () => {
    expect(ecrireLigne([{ texte: 'Check', gras: true }, { texte: '-out', gras: true }])).toBe('**Check-out**')
  })

  it('un style fait d’espaces reste du texte', () => {
    expect(ecrireLigne([{ texte: 'a' }, { texte: '  ', gras: true, rouge: true }, { texte: 'b' }])).toBe('a  b')
  })

  it('l’italique au milieu d’un mot se perd plutôt que de laisser des soulignés', () => {
    expect(ecrireLigne([{ texte: 'sup', italique: true }, { texte: 'er' }])).toBe('super')
    // Dans le gras, l'italique est bordé d'étoiles : il se garde.
    expect(ecrireLigne([{ texte: 'sup', italique: true, gras: true }, { texte: 'er' }])).toBe('**_sup_**er')
  })

  it('aller-retour : une ligne écrite se relit à l’identique', () => {
    for (const ligne of [
      'Wifi : **inka2026**',
      '- **Cerro Alegre**, https://cerro.cl',
      '** pas du gras**',
      'x** **y**',
      '**a** et **b**',
      '!!**Bus**!! à _6 h_, ++sans faute++ ~~ni retard~~',
      '**a****_b_**',
      '',
    ]) {
      expect(ecrireLigne(morceaux(ligne))).toBe(ligne)
    }
  })
})

describe('sansMarques', () => {
  it('retire les marques des styles et des titres, garde les listes', () => {
    expect(sansMarques('# Courses\n- [ ] **Pain**\n!!Bus à _6 h_!!')).toBe('Courses\n- [ ] Pain\nBus à 6 h')
  })

  it('garde les lignes d’un texte entier', () => {
    expect(sansMarques('Wifi : **inka2026**\n**Check-out** 11 h')).toBe('Wifi : inka2026\nCheck-out 11 h')
  })
})
