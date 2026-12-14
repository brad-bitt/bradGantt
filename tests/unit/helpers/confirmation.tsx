import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmHost } from '@/components/ui/ConfirmHost'

/** Monte la fenêtre de `confirmer()`, comme le layout racine le fait dans l'appli. */
export function monterConfirmation() {
  render(<ConfirmHost />)
}

/** Répond à la question `message` en touchant `bouton` (« Annuler », « Supprimer »…). */
export async function repondreA(message: string, bouton: string) {
  const fenetre = await screen.findByRole('dialog', { name: message })
  await userEvent.click(within(fenetre).getByRole('button', { name: bouton }))
}
