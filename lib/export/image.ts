/**
 * Un SVG changé en PNG net : deux fois sa taille pour un écran Retina ou un vidéoprojecteur,
 * mais jamais au-delà de ce qu'un iPhone accepte de dessiner (environ 16 millions de pixels par
 * canevas, et 8 192 de côté) — au-delà, Safari rend une image vide sans rien dire.
 */
export function echellePng(largeur: number, hauteur: number, voulue = 2): number {
  return Math.max(0.25, Math.min(voulue, 8192 / largeur, 8192 / hauteur, Math.sqrt(16_000_000 / (largeur * hauteur))))
}

export function svgVersPng(svg: string, largeur: number, hauteur: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const echelle = echellePng(largeur, hauteur)
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(largeur * echelle)
      canvas.height = Math.round(hauteur * echelle)
      const ctx = canvas.getContext('2d')
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error('canevas indisponible')); return }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('image vide'))), 'image/png')
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('dessin illisible')) }
    img.src = url
  })
}

export function blobVersDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}
