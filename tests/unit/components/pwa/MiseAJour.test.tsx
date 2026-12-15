import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/pwa/version', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/version')>()),
  VERSION_ICI: 'v1',
}))

import { MiseAJour } from '@/components/pwa/MiseAJour'

function serveur(version: string) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version }))))
}

afterEach(() => { vi.unstubAllGlobals() })

describe('MiseAJour', () => {
  it('ne montre rien quand la version en ligne est la même', async () => {
    serveur('v1')
    await act(async () => { render(<MiseAJour />) })
    expect(screen.queryByText('Nouvelle version disponible')).toBeNull()
  })

  it('propose la nouvelle version, et « Plus tard » la range', async () => {
    serveur('v2')
    await act(async () => { render(<MiseAJour />) })
    expect(screen.getByText('Nouvelle version disponible')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mettre à jour' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard' }))
    expect(screen.queryByText('Nouvelle version disponible')).toBeNull()
  })
})
