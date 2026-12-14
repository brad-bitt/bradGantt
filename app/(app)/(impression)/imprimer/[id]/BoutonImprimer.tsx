'use client'
import { useEffect } from 'react'
import { Button } from '@/components/ui/Button'

/** « Imprimer ou PDF » : la boîte du navigateur propose les deux. Ouverte d'office à l'arrivée. */
export function BoutonImprimer({ auto }: { auto: boolean }) {
  useEffect(() => {
    if (!auto) return
    // Le temps que les polices se posent : sinon la première page sort en police de secours.
    const t = setTimeout(() => window.print(), 600)
    return () => clearTimeout(t)
  }, [auto])
  return <Button onClick={() => window.print()}>Imprimer ou enregistrer en PDF</Button>
}
