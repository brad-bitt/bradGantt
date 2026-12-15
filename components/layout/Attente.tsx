'use client'
import { Suspense, useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { commencerAttente, useAttente, versAutrePage } from '@/lib/ui/attente'
import { SigneQuiCharge } from './Chargement'

/** Au-delà, on cesse d'annoncer une page qui n'arrive pas : l'erreur, s'il y en a une, parlera. */
const NAVIGATION_MAX_MS = 20_000

/**
 * Une page demandée et pas encore là : un lien de l'appli touché ouvre une attente, que
 * l'arrivée de la nouvelle adresse referme. Rien ne s'affiche si la page arrive en moins de
 * 300 ms (préchargée, le plus souvent).
 */
function SuiviNavigation() {
  const pathname = usePathname()
  const search = useSearchParams()
  const fin = useRef<(() => void) | null>(null)

  useEffect(() => {
    const surClic = (e: MouseEvent) => {
      // Le premier élément actif sous le doigt doit être le lien lui-même : une étoile ou un
      // menu posés DANS une carte-lien ne mènent nulle part.
      const actif = (e.target as Element | null)?.closest?.('a[href], button, [role="button"], input, select, textarea, label, summary')
      if (!actif || actif.tagName !== 'A') return
      const a = actif as HTMLAnchorElement
      const ok = versAutrePage(
        { href: a.getAttribute('href') ?? '', target: a.target, download: a.hasAttribute('download') },
        window.location.href,
        { meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, bouton: e.button },
      )
      if (!ok) return
      fin.current?.()
      const terminer = commencerAttente('Chargement…')
      const garde = setTimeout(terminer, NAVIGATION_MAX_MS)
      fin.current = () => { clearTimeout(garde); terminer() }
    }
    // En capture, avant tout le reste : le `Link` de Next annule le clic natif (il navigue
    // lui-même), on ne peut donc pas attendre la remontée ni lire `defaultPrevented`.
    window.addEventListener('click', surClic, true)
    return () => window.removeEventListener('click', surClic, true)
  }, [])

  useEffect(() => {
    fin.current?.()
    fin.current = null
  }, [pathname, search])

  return null
}

/**
 * La pastille d'attente, en bas au milieu, au-dessus de la barre d'accueil : le signe qui se
 * trace sur un fond d'encre, et ce qu'on attend. Annoncée aux lecteurs d'écran.
 */
export function Attente() {
  const actuelle = useAttente((s) => s.attentes.at(-1))
  return (
    <>
      <Suspense fallback={null}><SuiviNavigation /></Suspense>
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
        {actuelle && (
          <div key={actuelle.id} data-testid="attente" className="anim-toast inline-flex items-center gap-2.5 rounded-full bg-ink py-2 pl-2 pr-4 text-sm font-medium text-paper shadow-float">
            <SigneQuiCharge size={24} className="rounded-[5px]" />
            {actuelle.message}
          </div>
        )}
      </div>
    </>
  )
}
