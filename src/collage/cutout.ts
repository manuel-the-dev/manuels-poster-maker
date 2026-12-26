import type { Look, PlacedFigure } from './types'

/** Freisteller mit Tonwerten, dazu Umriss und Schatten in kleiner Auflösung. */
export interface Cutout { /** Schatten in einer anderen Farbe, fürs Leuchten */ tinted: (color: string) => HTMLCanvasElement; photo: HTMLCanvasElement; shape: HTMLCanvasElement; shadow: HTMLCanvasElement; shadowPad: number; alpha: Uint8Array }

export const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

/** Tonwertkurve als Tabelle. Rein punktweise: Formen und Gesichter bleiben, wie sie sind. */
export function toneTable(look: Look, lo: number, hi: number, mid = 0.45) {
  const a = lo * 0.85, b = 1 - (1 - hi) * 0.85
  const c = look.contrast / 100
  const lift = Math.min(1.25, Math.max(0.42, Math.log(0.6) / Math.log(Math.min(0.9, Math.max(0.05, (mid - a) / Math.max(0.05, b - a))))))
  return Float32Array.from({ length: 256 }, (_, i) => {
    let v = i / 255
    if (look.tone !== 'farbe') v = Math.min(1, Math.max(0, (v - a) / Math.max(0.05, b - a)))
    // Dunkle Konzertfotos aufhellen, bis die Person im Raster gut steht
    if (look.tone === 'raster') v = v ** lift
    const s = v * v * (3 - 2 * v)
    if (look.tone === 'kopie') {
      // Wie zehnmal kopiert: fast nur noch Schwarz und Weiß; Kontrast schiebt die Schwelle.
      const m = Math.min(0.62, Math.max(0.09, (mid - a) / Math.max(0.05, b - a))) * (0.75 + c * 0.75), soft = 0.16 + m * 0.55
      const t = Math.min(1, Math.max(0, (v - m + soft / 2) / soft))
      return t * t * (3 - 2 * t)
    }
    const o = v + (s * s * (3 - 2 * s) - v) * c * 0.8
    return look.tone === 'negativ' ? 1 - o : o
  })
}

/** Ausschnitt in ganzen Bildpunkten, nie über den Rand: Safari zeichnet sonst gar nichts. */
export function within(at: number, size: number, full: number): [number, number] {
  const a = Math.min(full - 1, Math.max(0, Math.floor(at * full)))
  return [a, Math.min(full - a, Math.max(1, Math.round(size * full)))]
}

/** Look des Posters mit den Einstellungen dieser Person */
export const ownLook = (look: Look, f: Pick<PlacedFigure, 'fx'>): Look => {
  const tone = f.fx?.tone
  if (!tone || tone === look.tone) return look
  if (tone === 'raster') return { ...look, tone, halftone: 16, grain: 50 }
  return { ...look, tone, halftone: look.tone === 'raster' || tone === 'farbe' ? 0 : look.halftone, grain: look.tone === 'raster' ? 20 : look.grain }
}

export function makeCutout(img: ImageBitmap, mask: ImageBitmap | null, f: PlacedFigure, poster: Look): Cutout {
  const look = ownLook(poster, f), gain = 2 ** ((f.fx?.light ?? 0) / 70), solid = (f.fx?.alpha ?? 100) / 100
  const [sx, w] = within(f.box.x, f.box.w, img.width), [sy, h] = within(f.box.y, f.box.h, img.height)
  const photo = canvas(w, h)
  const g = photo.getContext('2d', { willReadFrequently: true })!
  const plain = toneTable(look, f.lo, f.hi, f.mid)
  // Helligkeit als Gamma: Schwarz und Weiß bleiben stehen.
  const table = gain === 1 ? plain : plain.map((v) => Math.max(0, v) ** (1 / gain))
  const dark = rgb(look.dark), light = rgb(look.light)
  const { fade } = f
  const rows = 1024
  const mc = canvas(w, Math.min(rows, h))
  const mg = mc.getContext('2d', { willReadFrequently: true })!
  mg.imageSmoothingQuality = 'high'
  const ramp = (d: number, size: number) => { const t = Math.min(1, Math.max(0, d / size)); return t * t * (3 - 2 * t) }
  const fx = Float32Array.from({ length: w }, (_, x) => (fade.l ? ramp(x, w * 0.09) : 1) * (fade.r ? ramp(w - 1 - x, w * 0.09) : 1))

  for (let y0 = 0; y0 < h; y0 += rows) {
    const n = Math.min(rows, h - y0)
    g.drawImage(img, sx, sy + y0, w, n, 0, y0, w, n)
    const d = g.getImageData(0, y0, w, n)
    const p = d.data
    let m: Uint8ClampedArray | null = null
    if (mask) {
      const kx = mask.width / img.width, ky = mask.height / img.height
      mg.clearRect(0, 0, w, rows)
      mg.drawImage(mask, -sx, -sy - y0, mask.width / kx, mask.height / ky)
      m = mg.getImageData(0, 0, w, n).data
    }
    for (let y = 0; y < n; y++) {
      const fy = (fade.b ? ramp(h - 1 - (y + y0), h * 0.2) : 1) * (fade.t ? ramp(y + y0, h * 0.06) : 1)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        // Maske etwas enger ziehen, damit kein Saum vom alten Hintergrund bleibt.
        let al = m ? Math.min(1, Math.max(0, (m[i + 3] / 255 - 0.3) / 0.5)) : 1
        al *= fx[x] * fy * (p[i + 3] / 255)
        if (al === 0) { p[i + 3] = 0; continue }
        if (look.tone === 'farbe') {
          p[i] = table[p[i]] * 255; p[i + 1] = table[p[i + 1]] * 255; p[i + 2] = table[p[i + 2]] * 255
        } else {
          const l = table[Math.round(0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2])]
          if (look.tone !== 'duotone') p[i] = p[i + 1] = p[i + 2] = l * 255
          else for (let k = 0; k < 3; k++) p[i + k] = dark[k] + (light[k] - dark[k]) * l
        }
        p[i + 3] = al * solid * 255
      }
    }
    g.putImageData(d, 0, y0)
  }

  const k = Math.min(1, 1400 / Math.max(w, h))
  const shape = canvas(w * k, h * k)
  const s = shape.getContext('2d')!
  s.imageSmoothingQuality = 'high'
  s.drawImage(photo, 0, 0, shape.width, shape.height)
  s.globalCompositeOperation = 'source-in'
  s.fillStyle = look.outlineColor
  s.fillRect(0, 0, shape.width, shape.height)

  const q = canvas(48, 48), qg = q.getContext('2d', { willReadFrequently: true })!
  qg.drawImage(shape, 0, 0, 48, 48)
  const qa = qg.getImageData(0, 0, 48, 48).data
  const alpha = Uint8Array.from({ length: 48 * 48 }, (_, i) => qa[i * 4 + 3])

  const sh = makeShadow(shape), tints = new Map<string, HTMLCanvasElement>()
  const tinted = (color: string) => {
    let t = tints.get(color)
    if (!t) {
      t = canvas(sh.shadow.width, sh.shadow.height)
      const q = t.getContext('2d')!
      q.drawImage(sh.shadow, 0, 0)
      q.globalCompositeOperation = 'source-in'
      q.fillStyle = color
      q.fillRect(0, 0, t.width, t.height)
      if (tints.size > 6) tints.clear()
      tints.set(color, t)
    }
    return t
  }
  return { photo, shape, ...sh, alpha, tinted }
}

/** Weichgezeichneter Umriss. Selbst gerechnet, weil Safari keine Canvas-Filter kennt. */
function makeShadow(shape: HTMLCanvasElement) {
  const k = 260 / Math.max(shape.width, shape.height)
  const pad = 40
  const shadow = canvas(shape.width * k + 2 * pad, shape.height * k + 2 * pad)
  const g = shadow.getContext('2d', { willReadFrequently: true })!
  g.drawImage(shape, pad, pad, shadow.width - 2 * pad, shadow.height - 2 * pad)
  const { width: w, height: h } = shadow
  const d = g.getImageData(0, 0, w, h)
  let a = Float32Array.from({ length: w * h }, (_, i) => d.data[i * 4 + 3])
  const blur = (step: number, len: number, line: number, count: number) => {
    const out = new Float32Array(a.length), r = 7
    for (let c = 0; c < count; c++) {
      let sum = 0
      for (let i = -r; i < len; i++) {
        if (i + r < len) sum += a[c * line + (i + r) * step]
        if (i - r - 1 >= 0) sum -= a[c * line + (i - r - 1) * step]
        if (i >= 0) out[c * line + i * step] = sum / (2 * r + 1)
      }
    }
    a = out
  }
  for (let i = 0; i < 3; i++) { blur(1, w, w, h); blur(w, h, 1, w) }
  for (let i = 0; i < a.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 0; d.data[i * 4 + 3] = a[i] }
  g.putImageData(d, 0, 0)
  return { shadow, shadowPad: pad }
}
