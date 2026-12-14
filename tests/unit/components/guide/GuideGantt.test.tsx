import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ETAPES_GUIDE, GuideGantt } from '@/components/guide/GuideGantt'
import { Legende } from '@/components/guide/Legende'

describe('GuideGantt', () => {
  it('fait défiler les étapes, puis se ferme sur « C’est parti »', () => {
    const onClose = vi.fn()
    render(<GuideGantt open onClose={onClose} />)
    expect(screen.getByRole('heading', { name: ETAPES_GUIDE[0].titre })).toBeTruthy()
    for (let i = 1; i < ETAPES_GUIDE.length; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Suivant' }))
      expect(screen.getByRole('heading', { name: ETAPES_GUIDE[i].titre })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Précédent' }))
    expect(screen.getByRole('heading', { name: ETAPES_GUIDE.at(-2)!.titre })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: `Aller à « ${ETAPES_GUIDE.at(-1)!.titre} »` }))
    fireEvent.click(screen.getByRole('button', { name: 'C’est parti' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('chaque scène a un nom pour le lecteur d’écran', () => {
    render(<GuideGantt open onClose={() => {}} />)
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/barre/)
  })
})

describe('Legende', () => {
  it('explique chaque signe de la frise', () => {
    render(<Legende open onClose={() => {}} />)
    expect(screen.getByText(/Une flèche rouge/)).toBeTruthy()
    expect(screen.getByText('Aujourd’hui.')).toBeTruthy()
  })
})
