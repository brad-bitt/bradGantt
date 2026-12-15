import Link from 'next/link'
import { UserMenu } from './UserMenu'
import { Wordmark } from './Logo'

/**
 * En-tête HORS projet (la liste « Mes projets ») : la marque, qui ramène à la liste, et le menu
 * du compte. L'en-tête d'un projet est `ProjectHeader`.
 *
 * Dans l'appli installée de l'iPhone, la page passe sous l'heure et la batterie : l'en-tête
 * s'allonge de la barre d'état (`safe-area-inset-top`, nul ailleurs) et la peint de son papier.
 */
export function AppHeader() {
  return (
    <header className="flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 pt-[env(safe-area-inset-top)] items-center justify-between gap-2 border-b border-line bg-paper px-4 sm:px-6">
      {/* Signe + nom, sans soulignement : l'or ne signifie que « actif ». */}
      <Link href="/projects" className="zone-tactile rounded-control focus-ring"><Wordmark /></Link>
      <UserMenu />
    </header>
  )
}
