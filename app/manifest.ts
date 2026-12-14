import type { MetadataRoute } from 'next'

/**
 * Manifeste de l'application installée (« Ajouter à l'écran d'accueil »). Plein écran sans barre
 * d'adresse, ouverte sur la liste des projets. Les couleurs reprennent le papier du thème clair :
 * c'est le fond qu'on voit le temps que la page se charge.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'BradGantt',
    short_name: 'BradGantt',
    description: 'Des Gantt partagés, simplement.',
    lang: 'fr',
    start_url: '/projects',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#F6F3EC',
    theme_color: '#F6F3EC',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
