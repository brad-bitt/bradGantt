import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { Toaster } from '@/components/ui/Toast'
import { ConfirmHost } from '@/components/ui/ConfirmHost'
import { THEME_BOOT_SCRIPT } from '@/components/layout/ThemeToggle'
import { ServiceWorkerRegistrar } from '@/components/pwa/ServiceWorkerRegistrar'
import { MiseAJour } from '@/components/pwa/MiseAJour'
import { EcranOuverture, OUVERTURE_BOOT_SCRIPT } from '@/components/layout/Chargement'
import { Attente } from '@/components/layout/Attente'

// Fontes hébergées dans app/fonts (sous-ensemble latin de Google Fonts, licence OFL) plutôt que
// next/font/google : le build ne dépend plus d'un téléchargement chez Google, qui a déjà échoué
// de façon passagère sur Vercel. Les trois fichiers sont variables, d'où les plages de graisses.
// Fraunces : axes wght + opsz, l'axe optique suit la taille.
const fraunces = localFont({
  src: './fonts/fraunces-100-900.woff2',
  weight: '100 900',
  variable: '--font-fraunces',
  adjustFontFallback: 'Times New Roman',
})
// IBM Plex Sans : graisses employées 400 corps, 500 libellés, 600 initiales.
const plex = localFont({ src: './fonts/plex-100-700.woff2', weight: '100 700', variable: '--font-plex' })
const mono = localFont({ src: './fonts/jetbrains-100-800.woff2', weight: '100 800', variable: '--font-jetbrains-mono' })

export const metadata: Metadata = {
  title: 'BradGantt',
  description: 'Des Gantt partagés, simplement.',
  applicationName: 'BradGantt',
  // Appli ajoutée à l'écran d'accueil de l'iPhone : plein écran, nom court sous l'icône, barre
  // d'état ordinaire (« default »). Les iOS récents l'ignorent et font passer la page sous
  // l'heure : les en-têtes et les pages sans en-tête s'écartent donc de `safe-area-inset-top`,
  // qui vaut zéro là où la barre d'état ne recouvre rien.
  appleWebApp: { capable: true, title: 'BradGantt', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
}

// La couleur de la barre du navigateur et de la barre d'état suit le papier, clair ou sombre.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // `cover` : sans lui, `env(safe-area-inset-*)` vaut zéro, et dans l'appli installée de
  // l'iPhone le bas des fenêtres passait sous la barre d'accueil.
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F3EC' },
    { media: '(prefers-color-scheme: dark)', color: '#1C1915' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // `suppressHydrationWarning` : le script ci-dessous pose `data-theme` sur <html> avant que
    // React ne se monte, et l'attribut n'existe pas dans le HTML rendu par le serveur. C'est
    // voulu, et c'est le seul écart toléré sur cet élément.
    <html lang="fr" className={`${fraunces.variable} ${plex.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        {/* Premier enfant du corps, donc exécuté avant que le reste ne soit analysé : le thème
            est en place au premier pixel peint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Avant l'écran d'ouverture : décide, avant le premier pixel, s'il doit jouer. */}
        <script dangerouslySetInnerHTML={{ __html: OUVERTURE_BOOT_SCRIPT }} />
        <EcranOuverture />
        {children}
        <Toaster />
        <ConfirmHost />
        <ServiceWorkerRegistrar />
        <MiseAJour />
        <Attente />
      </body>
    </html>
  )
}
