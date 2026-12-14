'use client'
import { useEffect, useState, useTransition } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Menu } from '@/components/ui/Menu'
import { signOut } from '@/app/(app)/(accueil)/projects/actions'
import { currentTheme, followSystemTheme, toggleTheme, type Theme } from './ThemeToggle'
import { useProfile } from './ProfileProvider'
import { NotificationsDialog } from '@/components/pwa/NotificationsDialog'
import { disablePush } from '@/lib/push/client'

/**
 * L'avatar de l'utilisateur, à droite des deux en-têtes. Nom, thème et déconnexion passent
 * derrière lui : à côté du fil d'Ariane et des onglets d'un projet, trois commandes de compte
 * en clair dans l'en-tête faisaient jeu égal avec la navigation.
 */
export function UserMenu() {
  const profile = useProfile()
  const [theme, setTheme] = useState<Theme>('light')
  const [, start] = useTransition()
  const [notifsOpen, setNotifsOpen] = useState(false)

  // Le thème vit sur <html>, hors de React : on le relit au montage pour que le libellé dise ce
  // que fera le clic, pas ce que supposait le rendu serveur. Le menu est dans les deux en-têtes :
  // c'est lui qui fait suivre le système à toute l'application tant qu'aucun choix n'est fait.
  useEffect(() => {
    setTheme(currentTheme())
    return followSystemTheme(setTheme)
  }, [])

  return (
    <>
    <Menu
      label="Menu du compte"
      trigger={<Avatar name={profile.displayName} color={profile.color} src={profile.avatarUrl} size="sm" me />}
      entries={[
        {
          kind: 'heading',
          id: 'who',
          label: (
            <>
              <span className="block font-ui text-sm font-medium text-ink">{profile.displayName}</span>
              <span className="block">{profile.email}</span>
            </>
          ),
        },
        {
          id: 'theme',
          label: theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre',
          onSelect: () => setTheme(toggleTheme()),
        },
        { id: 'notifications', label: 'Notifications et appli', onSelect: () => setNotifsOpen(true) },
        {
          id: 'signout',
          label: 'Déconnexion',
          // L'appareil cesse d'abord de recevoir les nouvelles de ce compte : un téléphone prêté
          // ne doit pas prévenir le compte suivant de ce qui arrive au précédent.
          onSelect: () => start(async () => { await disablePush(); await signOut() }),
        },
      ]}
    />
    <NotificationsDialog open={notifsOpen} onClose={() => setNotifsOpen(false)} />
    </>
  )
}
