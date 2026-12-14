import { describe, expect, it } from 'vitest'
import { compteARebours, phraseJourJ } from '@/lib/gantt/jour-j'

describe('jour J', () => {
  it('compte à rebours, puis après', () => {
    expect(compteARebours(null, '2026-10-06')).toBeNull()
    expect(compteARebours('2026-11-17', '2026-10-06')).toBe('J-42')
    expect(compteARebours('2026-10-06', '2026-10-06')).toBe('Jour J')
    expect(compteARebours('2026-10-03', '2026-10-06')).toBe('J+3')
  })
  it('se dit en phrase', () => {
    expect(phraseJourJ('2026-10-07', '2026-10-06')).toBe('demain')
    expect(phraseJourJ('2026-11-17', '2026-10-06')).toBe('dans 42 jours')
    expect(phraseJourJ('2026-10-03', '2026-10-06')).toBe('il y a 3 jours')
  })
})
