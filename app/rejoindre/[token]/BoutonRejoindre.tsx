'use client'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/Button'

/** Le bouton du formulaire : il se grise le temps que la base pose l'adhésion, pas de double envoi. */
export function BoutonRejoindre() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending} className="w-full sm:w-auto">
      {pending ? 'Un instant…' : 'Rejoindre le projet'}
    </Button>
  )
}
