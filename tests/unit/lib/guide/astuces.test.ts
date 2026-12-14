import { describe, expect, it } from 'vitest'
import { ASTUCES, astuceAMontrer, type Releve } from '@/lib/guide/astuces'

const r = (p: Partial<Releve> = {}): Releve => ({ liens: 0, jalons: 0, groupes: 0, retards: 0, conflits: 0, ...p })

describe('astuceAMontrer', () => {
  it('au chargement, ne parle que du retard et des flèches impossibles', () => {
    expect(astuceAMontrer(null, r({ liens: 3, jalons: 1 }))).toBeNull()
    expect(astuceAMontrer(null, r({ retards: 2, conflits: 1 }))).toBe(ASTUCES.retard)
    expect(astuceAMontrer(null, r({ conflits: 1 }))).toBe(ASTUCES.conflit)
  })

  it('dit le geste qu’on vient de faire', () => {
    expect(astuceAMontrer(r(), r({ liens: 1 }))).toBe(ASTUCES.lien)
    expect(astuceAMontrer(r(), r({ jalons: 1 }))).toBe(ASTUCES.jalon)
    expect(astuceAMontrer(r(), r({ groupes: 1 }))).toBe(ASTUCES.groupe)
    expect(astuceAMontrer(r({ liens: 1 }), r({ liens: 2, conflits: 1 }))).toBe(ASTUCES.conflit)
  })

  it('se tait quand on retire', () => {
    expect(astuceAMontrer(r({ liens: 2 }), r({ liens: 1 }))).toBeNull()
  })
})
