// Icônes de l'application installée (manifeste) et des notifications, depuis le même dessin que
// app/icon.svg. Fichiers versionnés ; relancer `node scripts/pwa-icons.mjs` après toute
// modification du signe. `sharp` vient des dépendances de Next, comme pour make-icons.mjs.
import sharp from 'sharp'
import { readFileSync } from 'node:fs'

const root = new URL('..', import.meta.url).pathname
const svg = readFileSync(`${root}/app/icon.svg`, 'utf8')
const bars = svg.match(/<rect x=[^>]+>/g).join('')

// `maskable` : Android découpe l'icône en cercle ou en goutte ; le dessin doit tenir dans le
// disque central. Même fond d'encre, barres réduites à 70 % et recentrées.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2A2622"/><g transform="translate(9.6 9.6) scale(0.7)">${bars}</g></svg>`
// Pastille de la barre d'état Android : Android n'en garde que l'opacité, d'où une silhouette
// blanche sur fond transparent.
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${bars.replace(/fill="#[0-9A-F]{6}"/gi, 'fill="#FFFFFF"')}</svg>`

const jobs = [
  ['icon-192.png', svg, 192],
  ['icon-512.png', svg, 512],
  ['maskable-512.png', maskable, 512],
  ['badge-96.png', badge, 96],
]
for (const [name, source, size] of jobs) {
  await sharp(Buffer.from(source), { density: 768 }).resize(size, size, { kernel: 'lanczos3' }).png().toFile(`${root}/public/icons/${name}`)
}
