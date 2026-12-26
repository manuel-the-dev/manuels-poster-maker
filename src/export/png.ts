import { paintScene, reach, type View } from '../collage/paint'
import { withBleed } from '../poster/formats'
import type { ImageAsset, Scene } from '../poster/types'
import { encodePng, type Strip } from './pngEncoder'
import { originals } from './originals'

export const DPI = 300
export const pixels = (mm: number, dpi = DPI) => Math.round((mm / 25.4) * dpi)

/** Zeichnet eine Fläche streifenweise; pad überlappt, damit Effekte und Kantenglättung an den Nähten stimmen. */
export function strips(width: number, rows: number, pad: number, alpha: boolean, draw: (g: CanvasRenderingContext2D, y: number, height: number) => void): { strip: Strip; free: () => void } {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = rows + 2 * pad
  const g = canvas.getContext('2d', { willReadFrequently: true, alpha })
  if (!g) throw new Error('Zu wenig Speicher für dieses Format.')
  g.imageSmoothingQuality = 'high'
  return {
    strip: (y, h) => {
      g.setTransform(1, 0, 0, 1, 0, 0)
      if (alpha) g.clearRect(0, 0, width, canvas.height)
      else { g.fillStyle = '#ffffff'; g.fillRect(0, 0, width, canvas.height) }
      draw(g, y - pad, canvas.height)
      return g.getImageData(0, pad, width, h).data
    },
    free: () => { canvas.width = canvas.height = 0 },
  }
}

/** PNG mit echten 300 dpi, direkt aus den Originalbildern und Schriftkonturen gerechnet. */
export async function renderPng(input: Scene, bleed: number, get: (id: string) => ImageAsset | undefined, progress: (p: number) => void, rows = 512): Promise<Blob> {
  const scene = withBleed(input, bleed)
  const mmW = scene.width + 2 * bleed, mmH = scene.height + 2 * bleed
  const width = pixels(mmW), height = pixels(mmH)
  const kx = width / mmW, ky = height / mmH
  const src = await originals(scene, get)
  const s = strips(width, Math.min(rows, height), reach(scene, kx), false, (g, y, h) => {
    const view: View = { kx, ky, ox: bleed * kx, oy: bleed * ky - y, w: width, h }
    paintScene(g, scene, view, src)
  })
  try { return await encodePng(width, height, DPI, s.strip, rows, progress) } finally { src.free(); s.free() }
}
