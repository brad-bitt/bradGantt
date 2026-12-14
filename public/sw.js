/* Service worker de BradGantt : il reçoit les notifications push et ouvre la bonne page au
 * toucher. Rien n'est mis en cache : l'application lit des données partagées en temps réel, une
 * page périmée servie hors ligne ferait plus de mal que de bien. */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Chrome n'a plus besoin d'un gestionnaire `fetch` pour proposer l'installation, mais certains
// navigateurs Android l'exigent encore : celui-ci laisse passer toutes les requêtes telles quelles.
self.addEventListener('fetch', () => {})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  // Sur un appareil Apple, chaque push DOIT afficher quelque chose, sinon Safari retire la
  // permission : on affiche donc toujours, même si l'appli est ouverte.
  event.waitUntil(
    self.registration.showNotification(data.title || 'BradGantt', {
      body: data.body || '',
      tag: data.tag,
      renotify: !!data.tag,
      timestamp: data.timestamp,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: data.url || '/projects' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = (event.notification.data && event.notification.data.url) || '/projects'
  // Seulement un chemin de l'application : une adresse venue d'ailleurs ne s'ouvre pas.
  const url = new URL(path.startsWith('/') ? path : '/projects', self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
      if (open) {
        // `WindowClient.navigate()` échoue dans l'appli installée de l'iPhone : on demande à la
        // page de naviguer elle-même, puis on la met au premier plan.
        open.postMessage({ type: 'bradgantt:open', url })
        return open.focus()
      }
      return self.clients.openWindow(url)
    })(),
  )
})
