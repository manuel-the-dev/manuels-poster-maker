import type { ImageAsset } from '../poster/types'
import { assets } from './assets'
import { extractPalette } from './palette'

export { assets }

const PREVIEW = 1600

/** Handys zeichnen höchstens etwa 16 Millionen Bildpunkte auf einmal; größere Fotos werden dort vorher verkleinert. */
const PHONE = 12_000_000
export async function fitDevice(blob: Blob): Promise<Blob> {
  if (!matchMedia('(pointer: coarse)').matches) return blob
  const b = await createImageBitmap(blob).catch(() => null)
  if (!b) return blob
  const k = Math.sqrt(PHONE / (b.width * b.height))
  if (k >= 1) { b.close(); return blob }
  const c = draw(b, Math.floor(b.width * k), Math.floor(b.height * k))
  b.close()
  const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, blob.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.95))
  c.width = c.height = 0
  return out ?? blob
}

export async function addImage(blob: Blob, id: string = crypto.randomUUID()): Promise<{ asset: ImageAsset; palette: string[] }> {
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(blob) } catch { throw new Error('Dieses Bildformat kann der Browser nicht lesen. Nimm JPG, PNG oder WebP.') }
  const { width, height } = bmp
  const k = Math.min(1, PREVIEW / Math.max(width, height))
  const small = draw(bmp, Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)))
  const tiny = draw(small, 96, 96)
  bmp.close()
  const previewBlob = await new Promise<Blob>((ok, no) =>
    small.toBlob((b) => (b ? ok(b) : no(new Error('Vorschau konnte nicht erzeugt werden'))), blob.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.92))
  const px = tiny.getContext('2d')!.getImageData(0, 0, 96, 96).data
  const asset: ImageAsset = { id, blob, previewUrl: URL.createObjectURL(previewBlob), width, height, ...edgeOf(px), palette: extractPalette(px), mid: middle(px) }
  assets.set(asset.id, asset)
  return { asset, palette: asset.palette! }
}

function draw(src: CanvasImageSource, w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: w < 200 })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, 0, 0, w, h)
  return c
}

function middle(d: Uint8ClampedArray) {
  const l: number[] = []
  for (let i = 0; i < d.length; i += 4) l.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])
  return l.sort((a, b) => a - b)[l.length >> 1] / 255
}

function edgeOf(d: Uint8ClampedArray): { lightEdge: boolean; edge: string | null } {
  const ring: number[][] = []
  for (let i = 0; i < 96; i++)
    for (const p of [i, 95 * 96 + i, i * 96, i * 96 + 95]) ring.push([d[p * 4], d[p * 4 + 1], d[p * 4 + 2]])
  const light = ring.filter((p) => Math.min(...p) > 238).length / ring.length
  const mid = [0, 1, 2].map((k) => ring.map((p) => p[k]).sort((a, b) => a - b)[ring.length >> 1])
  const same = ring.filter((p) => p.every((v, k) => Math.abs(v - mid[k]) <= 9)).length / ring.length
  return { lightEdge: light > 0.2, edge: same > 0.97 ? '#' + mid.map((v) => v.toString(16).padStart(2, '0')).join('') : null }
}
