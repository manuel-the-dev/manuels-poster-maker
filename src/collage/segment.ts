import { addImage } from '../lib/image'
import { assets } from '../lib/assets'
import { canvas } from './cutout'
import { encode, N } from './silhouette'
import type { Figure } from './types'

const WORK = 2048
/** Veröffentlichte Fassung ohne lokalen Server */
const WEB = import.meta.env.VITE_WEB === '1'

async function draw(blob: Blob, max: number) {
  const b = await createImageBitmap(blob)
  const k = Math.min(1, max / Math.max(b.width, b.height))
  const c = canvas(b.width * k, b.height * k)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(b, 0, 0, c.width, c.height)
  b.close()
  return c
}

const toBlob = (c: HTMLCanvasElement, type = 'image/png', q?: number) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Bild konnte nicht gespeichert werden'))), type, q))

/** Maske als weißes Bild mit Deckkraft ablegen */
export async function saveMask(c: HTMLCanvasElement): Promise<string> {
  const g = c.getContext('2d')!
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.restore()
  return (await addImage(await toBlob(c))).asset.id
}

/** Umriss, Anschnitte und Tonwertumfang der Person aus Foto und Maske ablesen */
export async function analyse(imageId: string, maskId: string | null, face?: Figure['face']): Promise<Pick<Figure, 'box' | 'cut' | 'lo' | 'hi' | 'mid' | 'sil'>> {
  const S = 256
  const read = async (id: string) => {
    const b = await createImageBitmap(assets.get(id)!.blob)
    const c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true })!
    g.imageSmoothingQuality = 'high'
    g.drawImage(b, 0, 0, S, S)
    b.close()
    return g.getImageData(0, 0, S, S).data
  }
  const px = await read(imageId), m = maskId ? await read(maskId) : null
  const on = (x: number, y: number) => (m ? m[(y * S + x) * 4 + 3] : px[(y * S + x) * 4 + 3]) > 100
  const cols = new Array<number>(S).fill(0), rows = new Array<number>(S).fill(0), hist = new Array<number>(256).fill(0)
  let n = 0
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (on(x, y)) {
    cols[x]++; rows[y]++; n++
    const i = (y * S + x) * 4
    hist[Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])]++
  }
  if (n < S * S * 0.004) throw new Error('leer')
  // Mittlere Helligkeit nach Möglichkeit am Gesicht messen, damit helle oder dunkle Kleidung es nicht verfälscht
  const skin: number[] = []
  if (face) for (let y = Math.floor(face.y * S); y < (face.y + face.h) * S; y++) for (let x = Math.floor(face.x * S); x < (face.x + face.w) * S; x++) if (x >= 0 && y >= 0 && x < S && y < S && on(x, y)) {
    const i = (y * S + x) * 4
    skin.push((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255)
  }
  skin.sort((a, b) => a - b)
  // Einzelne Flusen zählen nicht zum Umriss.
  const span = (a: number[]) => { const t = 2; const f = a.findIndex((v) => v > t); let l = S - 1; while (l > f && a[l] <= t) l--; return [f, l] }
  const [x0, x1] = span(cols), [y0, y1] = span(rows)
  const pct = (q: number) => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= n * q) return i / 255 } return 1 }
  const lo = pct(0.015), hi = pct(0.985)
  const edge = 3
  // Grober Umriss innerhalb des Rahmens
  const sil = encode(Array.from({ length: N }, (_, j) => {
    let row = 0
    for (let i = 0; i < N; i++) {
      let hit = 0
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) if (on(Math.min(S - 1, Math.floor(x0 + ((i + (a + 0.5) / 4) / N) * (x1 - x0 + 1))), Math.min(S - 1, Math.floor(y0 + ((j + (b + 0.5) / 4) / N) * (y1 - y0 + 1))))) hit++
      if (hit >= 7) row |= 1 << i
    }
    return row
  }))
  return {
    box: { x: x0 / S, y: y0 / S, w: (x1 - x0 + 1) / S, h: (y1 - y0 + 1) / S },
    cut: { l: x0 < edge && cols[x0 + 1] > S * 0.05, r: x1 > S - 1 - edge && cols[x1 - 1] > S * 0.05, t: y0 < edge && rows[y0 + 1] > S * 0.05, b: y1 > S - 1 - edge && rows[y1 - 1] > S * 0.05 },
    sil, mid: skin.length > 8 ? skin[skin.length >> 1] : pct(0.5), lo: Math.min(lo, 0.4), hi: Math.max(hi, 0.6),
  }
}

let worker: Worker | null = null, calls = 0, idle = 0
type Reply = { id: number; load?: number; done?: boolean; empty?: boolean; error?: string; mask?: ImageBitmap; face?: Figure['face'] | null }

/** Fortschritt beim einmaligen Laden der Modelle, 0 bis 1; null, wenn nichts lädt */
let onLoad: (p: number | null) => void = () => {}
export const watchModel = (f: typeof onLoad) => { onLoad = f }

/** Rechnet in einem eigenen Thread. Stürzt er ab, bekommt das nächste Foto einen frischen. */
function runModel(img?: ImageBitmap): Promise<Reply> {
  return new Promise((ok, no) => {
    clearTimeout(idle)
    const w = (worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    const id = ++calls
    const close = () => { clearTimeout(timer); onLoad(null); w.removeEventListener('message', hear); w.removeEventListener('error', fail) }
    const stop = (e: Error) => { close(); w.terminate(); if (worker === w) worker = null; no(e) }
    const fail = (e: ErrorEvent) => stop(new Error(e.message || 'Freistellen abgebrochen'))
    const hear = (e: MessageEvent<Reply>) => {
      const m = e.data
      if (m.id !== id) return
      if (m.load !== undefined) return onLoad(m.load < 1 ? m.load : null)
      if (m.error) return stop(new Error(m.error))
      close()
      // Handys brauchen den Speicher für Vorschau und Export zurück.
      if (small()) idle = window.setTimeout(() => { if (worker === w) { w.terminate(); worker = null } }, 20_000)
      ok(m)
    }
    const timer = setTimeout(() => stop(new Error('Zeitüberschreitung')), 240_000)
    w.addEventListener('message', hear)
    w.addEventListener('error', fail)
    w.postMessage({ id, img }, img ? [img] : [])
  })
}
export const small = () => matchMedia('(pointer: coarse)').matches

/** Auf dem Rechner die Modelle schon holen, sobald die Collage offen ist */
export function warmUp() { if (WEB && !small()) void runModel().catch(() => {}) }

/** Freistellen durch macOS über den lokalen Server; null, wenn das hier nicht geht. */
async function askMac(blob: Blob): Promise<{ mask: HTMLCanvasElement; face?: Figure['face'] } | null> {
  if (WEB) return null
  let r: Response
  try { r = await fetch('/freistellen', { method: 'POST', body: blob, signal: AbortSignal.timeout(90_000) }) } catch { return null }
  if (r.status === 204) throw new Error('leer')
  if (!r.ok || r.headers.get('content-type') !== 'image/png') return null
  const mask = await draw(await r.blob(), WORK), g = mask.getContext('2d')!, d = g.getImageData(0, 0, mask.width, mask.height)
  // Helligkeit der Maske wird zur Deckkraft.
  for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = d.data[i]
  g.putImageData(d, 0, 0)
  const v = (r.headers.get('x-gesicht') ?? '').split(' ').map(Number)
  return { mask, ...(v.length === 4 && v.every(Number.isFinite) ? { face: { x: v[0], y: v[1], w: v[2], h: v[3] } } : {}) }
}

let queue: Promise<unknown> = Promise.resolve()

/** Stellt eine Person frei. Alles läuft auf diesem Gerät; das Foto selbst wird nicht verändert. */
export async function cutOut(imageId: string): Promise<Figure> {
  const work = await draw(assets.get(imageId)!.blob, WORK)
  const px = work.getContext('2d')!.getImageData(0, 0, work.width, work.height).data
  let clear = 0
  for (let i = 3; i < px.length; i += 64) if (px[i] < 20) clear++
  let mask = work, more: Pick<Figure, 'face' | 'by'> = { by: 'mac' }
  // Schon freigestellte PNGs bringen ihre Maske mit.
  if (clear < px.length / 64 * 0.05) {
    const mac = WEB ? null : await askMac(await toBlob(work, 'image/jpeg', 0.95))
    if (mac) { mask = mac.mask; more = { by: 'mac', ...(mac.face ? { face: mac.face } : {}) } } else {
      // Das Modell rechnet ein Foto nach dem anderen.
      const job = queue.then(async () => runModel(await createImageBitmap(work)))
      queue = job.catch(() => {})
      const r = await job
      if (r.empty || !r.mask) throw new Error('leer')
      mask = canvas(r.mask.width, r.mask.height)
      mask.getContext('2d', { willReadFrequently: true })!.drawImage(r.mask, 0, 0)
      r.mask.close()
      more = { by: 'modell', ...(r.face ? { face: r.face } : {}) }
    }
  }
  const maskId = await saveMask(mask)
  return { id: crypto.randomUUID(), imageId, maskId, ...more, ...(await analyse(imageId, maskId, more.face)) }
}

/** Ohne Freisteller: das ganze Foto als Rechteck */
export const wholePhoto = (imageId: string): Figure => ({
  id: crypto.randomUUID(), imageId, maskId: null, box: { x: 0, y: 0, w: 1, h: 1 }, cut: { l: true, t: true, r: true, b: true }, lo: 0, hi: 1, sil: 'ffff'.repeat(N),
})
