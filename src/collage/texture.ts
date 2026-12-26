import type { Ground } from '../poster/backdrop'
import { hash, rng, smooth } from './noise'

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
const curve = (v: number) => { const i = Math.min(254, Math.max(0, Math.floor(v))); return lin[i] + (lin[i + 1] - lin[i]) * Math.min(1, v - i) }
const lum = (r: number, g: number, b: number) => 0.2126 * curve(r) + 0.7152 * curve(g) + 0.0722 * curve(b)

/** Hält eine Farbe so dunkel oder hell, dass die Schrift darauf immer lesbar bleibt. */
export function calm(c: number[], dark: boolean): number[] {
  // Stufenlos, damit in weichen Verläufen keine Kanten entstehen
  const [r, g, b] = c, l = lum(r, g, b)
  if (dark) {
    const k = l <= 0.045 ? 1 : ((0.045 + (0.075 * (l - 0.045)) / (l - 0.045 + 0.075)) / l) ** (1 / 2.3)
    return [r * k, g * k, b * k]
  }
  let lo = 0, hi = 1
  if (l >= 0.52) return [r, g, b]
  for (let i = 0; i < 9; i++) { const t = (lo + hi) / 2; if (lum(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t) < 0.52) lo = t; else hi = t }
  return [r + (255 - r) * hi, g + (255 - g) * hi, b + (255 - b) * hi]
}
const css = (c: number[], a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`

const blurs = new WeakMap<ImageBitmap, Map<string, HTMLCanvasElement>>()

/** Weichgezeichnetes Bild. Selbst gerechnet, weil Safari keine Canvas-Filter kennt. */
function blurred(img: ImageBitmap, strength: number, dark: boolean) {
  const key = `${strength}${dark}`
  let m = blurs.get(img)
  if (!m) blurs.set(img, (m = new Map()))
  const hit = m.get(key)
  if (hit) return hit
  const k = 420 / Math.max(img.width, img.height), w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k))
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h), soft = new Float32Array(w * h * 3)
  const r = Math.round(4 + strength * 0.3)
  for (let ch = 0; ch < 3; ch++) {
    let a = Float32Array.from({ length: w * h }, (_, i) => d.data[i * 4 + ch])
    const pass = (step: number, len: number, line: number, count: number) => {
      const o = new Float32Array(a.length)
      for (let l = 0; l < count; l++) {
        const at = (i: number) => a[l * line + Math.min(len - 1, Math.max(0, i)) * step]
        let sum = 0
        for (let i = -r; i <= r; i++) sum += at(i)
        for (let i = 0; i < len; i++) { o[l * line + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r) }
      }
      a = o
    }
    for (let i = 0; i < 3; i++) { pass(1, w, w, h); pass(w, h, 1, w) }
    for (let i = 0; i < a.length; i++) soft[i * 3 + ch] = a[i]
  }
  for (let i = 0; i < w * h; i++) {
    const q = calm([soft[i * 3], soft[i * 3 + 1], soft[i * 3 + 2]], dark)
    // Gestreute Rundung statt harter Farbstufen
    for (let k = 0; k < 3; k++) d.data[i * 4 + k] = Math.floor(q[k] + hash(i, k, 3))
    d.data[i * 4 + 3] = 255
  }
  g.putImageData(d, 0, 0)
  if (m.size > 12) m.clear()
  m.set(key, c)
  return c
}

/** Grundfläche in Millimetern zeichnen; g ist schon auf die Seite skaliert. */
export function fillGround(g: CanvasRenderingContext2D, G: Ground, W: number, H: number, base: string, img: ImageBitmap | null) {
  const E = 20
  g.fillStyle = base
  g.fillRect(-50, -50, W + 100, H + 100)
  const r = rng(G.seed * 5 + 2)
  const cs = G.colors.map((c) => calm(rgb(c), G.dark))
  const cover = (src: CanvasImageSource, w: number, h: number) => {
    const k = Math.max((W + 2 * E) / w, (H + 2 * E) / h)
    g.imageSmoothingQuality = 'high'
    g.drawImage(src, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k)
  }
  if (G.kind === 'verlauf') {
    const n = cs.length, a = [Math.PI / 2, Math.PI / 3, (2 * Math.PI) / 3, 0.2, -Math.PI / 2][G.seed % 5]
    const L = (Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * H) / 2
    const gr = g.createLinearGradient(W / 2 - Math.cos(a) * L, H / 2 - Math.sin(a) * L, W / 2 + Math.cos(a) * L, H / 2 + Math.sin(a) * L)
    // Drei Farben genügen; bei „Neu würfeln“ wechseln sie.
    const s = G.seed, pick = [cs[s % n], cs[(s + 1 + (s >> 1)) % n], cs[(s + 2) % n]]
    const calmTo = (c: number[]) => { const p = rgb(base), t = 1 - G.strength / 100; return c.map((v, i) => v + (p[i] - v) * t * 0.8) }
    pick.forEach((c, i) => gr.addColorStop(i / 2, css(calmTo(c))))
    g.fillStyle = gr
    g.fillRect(-50, -50, W + 100, H + 100)
  }
  if (G.kind === 'aura') {
    const R = Math.max(W, H)
    for (let i = 0; i < 7; i++) {
      const x = W * (r() * 1.2 - 0.1), y = H * (r() * 1.2 - 0.1), q = R * (0.35 + r() * 0.35), c = cs[i % cs.length], a = 0.35 + (G.strength / 100) * 0.6
      const gr = g.createRadialGradient(x, y, 0, x, y, q)
      for (const [t, v] of [[0, 1], [0.25, 0.85], [0.5, 0.5], [0.75, 0.16], [1, 0]]) gr.addColorStop(t, css(c, v * a))
      g.fillStyle = gr
      g.fillRect(-50, -50, W + 100, H + 100)
    }
  }
  if (G.kind === 'blur' && img) { const b = blurred(img, G.strength, G.dark); cover(b, b.width, b.height) }
  if (G.kind === 'foto' && img) {
    cover(img, img.width, img.height)
    g.fillStyle = G.dark ? `rgba(0,0,0,${0.45 + (G.strength / 100) * 0.42})` : `rgba(255,255,255,${0.5 + (G.strength / 100) * 0.42})`
    g.fillRect(-50, -50, W + 100, H + 100)
  }
}

const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const ridge = (x: number, y: number, s: number) => 1 - Math.abs(2 * smooth(x, y, s) - 1)

/** Abgenutzte Oberfläche: Wolken, Abplatzer, Kratzer, Staub. x, y in Hundertsteln der kurzen Seite. */
export function grungeAt(x: number, y: number, s: number, edge = 1): number {
  const cloud = smooth(x / 15, y / 15, s) * 0.6 + smooth(x / 5, y / 5, s + 1) * 0.4
  const wear = step(0.56, 0.86, smooth(x / 9, y / 9, s + 2) * 0.62 + smooth(x / 1.7, y / 1.7, s + 3) * 0.3 + smooth(x / 0.5, y / 0.5, s + 4) * 0.16)
  let v = (cloud - 0.5) * 34
  if (hash(Math.floor(x / 0.13), Math.floor(y / 0.13), s + 5) < wear * 0.62 * edge) v += 46 + 40 * wear
  const a = x + y * 0.07, b = x * 0.35 + y
  const m1 = smooth(x / 7, y / 16, s + 8), m2 = smooth(x / 18, y / 6, s + 9)
  if (m1 > 0.56 && smooth(a / 0.16, y / 30, s + 6) > 0.9) v += 58 * (m1 - 0.3)
  if (m2 > 0.62 && smooth(b / 0.14, x / 26, s + 7) > 0.92) v += 50 * (m2 - 0.3)
  if (hash(Math.floor(x / 0.22), Math.floor(y / 0.22), s + 10) > 0.9985) v += 95
  return v
}

/** Zerknittertes Papier: scharfe Falten, seitlich beleuchtet */
export function crumpleAt(x: number, y: number, s: number, _edge = 1): number {
  let v = 0
  for (const [k, a] of [[34, 150], [15, 80], [6.5, 34]]) {
    const wx = x / k + smooth(x / k / 1.7, y / k / 1.7, s + 3) * 0.8, wy = y / k + smooth(y / k / 1.7, x / k / 1.7, s + 4) * 0.8
    v += (ridge(wx + 0.05, wy + 0.035, s) - ridge(wx, wy, s)) * a * 1.5
  }
  return v + (smooth(x / 0.3, y / 0.3, s + 6) - 0.5) * 5
}
