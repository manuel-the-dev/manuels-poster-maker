import { CODE_W } from '../music/spotify'
import { textToPath } from '../poster/fonts'
import type { Scene, SceneItem } from '../poster/types'
import { canvas, ownLook, type Cutout } from './cutout'
import { hash, smooth } from './noise'
import { crumpleAt, fillGround, grungeAt } from './texture'
import type { CollageRaster, Look, PlacedFigure } from './types'

/** Ausschnitt der Zeichenfläche: Pixel = Millimeter × k + Versatz. */
export interface View { kx: number; ky: number; ox: number; oy: number; w: number; h: number }
export interface Sources { image: (id: string) => ImageBitmap | null; cutout: (figureId: string) => Cutout | null }

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const page = (g: CanvasRenderingContext2D, v: View) => g.setTransform(v.kx, 0, 0, v.ky, v.ox, v.oy)

/** Wie weit Effekte über einen Streifen hinausgreifen, in Pixeln */
export const reach = (scene: Scene, k: number) => 16 + (scene.collage && (scene.collage.look.halftone || scene.collage.figures.some((f) => f.fx?.tone)) ? Math.ceil(dotSize(scene.collage) * k * 1.6) : 0)

const paths = new WeakMap<SceneItem, Path2D>()

export function paintScene(g: CanvasRenderingContext2D, scene: Scene, v: View, src: Sources, ground?: HTMLCanvasElement) {
  for (const it of scene.items) {
    const top = it.kind === 'text' ? (it.up ? it.y - it.w - it.size * 2 : it.y - it.size * 2) : it.y - 1
    const end = it.kind === 'text' ? it.y + it.size * 1.2 : it.y + it.h + 1
    if (it.kind !== 'layer' && (end * v.ky + v.oy < 0 || top * v.ky + v.oy > v.h)) continue
    page(g, v)
    if (it.kind === 'layer') {
      if (it.layer === 'figuren') paintFigures(g, v, scene.collage!, src)
      else if (ground) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ground, 0, 0) }
      else paintGround(g, v, scene.collage!, src)
    } else if (it.kind === 'image') {
      const b = src.image(it.assetId)
      const q = it.crop
      if (b && q) {
        const x = Math.max(0, q.x * b.width), y = Math.max(0, q.y * b.height)
        // Safari zeichnet nichts, sobald der Ausschnitt auch nur minimal über das Bild hinausragt.
        g.drawImage(b, x, y, Math.min(q.w * b.width, b.width - x), Math.min(q.h * b.height, b.height - y), it.x, it.y, it.w, it.h)
      }
      else if (b) g.drawImage(b, it.x, it.y, it.w, it.h)
    } else if (it.kind === 'rect') {
      if (it.fill) { g.fillStyle = it.fill; g.fillRect(it.x, it.y, it.w, it.h) }
      if (it.stroke) { g.strokeStyle = it.stroke; g.lineWidth = it.strokeWidth ?? 0.1; g.strokeRect(it.x, it.y, it.w, it.h) }
    } else {
      let p = paths.get(it)
      if (!p) {
        if (it.kind === 'text') p = new Path2D(textToPath(it))
        else { const k = it.w / CODE_W; p = new Path2D(); p.addPath(new Path2D(it.d), new DOMMatrix([k, 0, 0, k, it.x, it.y])) }
        paths.set(it, p)
      }
      g.fillStyle = it.fill
      g.fill(p)
      if (it.kind === 'text' && it.weight) { g.strokeStyle = it.fill; g.lineWidth = it.weight * it.size; g.lineJoin = 'round'; g.stroke(p) }
    }
  }
}

export function paintGround(g: CanvasRenderingContext2D, v: View, c: CollageRaster, src?: Sources) {
  const { look, u, ground: G } = c
  page(g, v)
  if (G) fillGround(g, G, c.width, c.height, look.base, G.imageId ? src?.image(G.imageId) ?? null : null)
  else {
  if (look.gradient) {
    const gr = g.createLinearGradient(0, 0, 0, c.height)
    gr.addColorStop(0, look.base)
    gr.addColorStop(1, look.base2)
    g.fillStyle = gr
  } else g.fillStyle = look.base
  g.fillRect(-50, -50, c.width + 100, c.height + 100)
  }

  for (const p of c.patches) {
    page(g, v)
    g.fillStyle = p.color
    if (p.kind === 'flaeche') g.fillRect(p.x, p.y, p.w, p.h)
    else if (p.kind === 'kreis') { g.beginPath(); g.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w / 2, p.h / 2, 0, 0, 7); g.fill() }
    else {
      // Zellen auf ganze Pixel runden, sonst entstehen helle Fugen.
      g.setTransform(1, 0, 0, 1, 0, 0)
      const cw = (p.kind === 'pixel' ? 0.62 : 0.2) * u, chh = p.kind === 'pixel' ? cw * 0.42 : cw
      const X = (mm: number) => Math.round(mm * v.kx + v.ox), Y = (mm: number) => Math.round(mm * v.ky + v.oy)
      const [r, gg, b] = rgb(p.color)
      const from = Math.max(0, Math.floor(((-v.oy) / v.ky - p.y) / chh)), to = Math.min(Math.ceil(p.h / chh), Math.ceil(((v.h - v.oy) / v.ky - p.y) / chh))
      for (let j = from; j < to; j++) for (let i = 0; i < p.w / cw; i++) {
        const n = hash(i, j, p.seed)
        let k: number
        if (p.kind === 'pixel') {
          // Zerfallendes Pixelfeld: dichte Inseln, ausgefranste Ränder
          const dense = smooth(i / 13, j / 21, p.seed + 1) * 0.75 + smooth(i / 4, j / 5, p.seed + 2) * 0.35
          if (dense < 0.36 + n * 0.22) continue
          k = 0.86 + 0.14 * hash(i >> 2, j, p.seed + 3)
        } else k = n > 0.93 ? 2.1 : 0.45 + n * 0.75
        g.fillStyle = `rgb(${Math.min(255, r * k + (k > 1.5 ? 70 : 0))},${Math.min(255, gg * k + (k > 1.5 ? 70 : 0))},${Math.min(255, b * k + (k > 1.5 ? 70 : 0))})`
        const x0 = X(p.x + i * cw), y0 = Y(p.y + j * chh)
        g.fillRect(x0, y0, X(Math.min(p.x + p.w, p.x + (i + 1) * cw)) - x0, Y(Math.min(p.y + p.h, p.y + (j + 1) * chh)) - y0)
      }
    }
  }

  const tex = G?.kind === 'grunge' ? grungeAt : G?.kind === 'papier' ? crumpleAt : null
  if (!look.paper && !look.coarse && !tex) return
  const [br, bg, bb] = rgb(look.base)
  const sign = tex === grungeAt && br + bg + bb > 380 ? -1 : 1, power = G ? (0.35 + (G.strength / 100) * 1.1) * (tex === crumpleAt && br + bg + bb < 200 ? 0.75 : 1) : 0, ts = (G?.seed ?? 0) * 31 + 40
  const d = g.getImageData(0, 0, v.w, v.h), px = d.data
  const cell = 0.075 * u, pa = look.paper / 100, co = look.coarse / 100
  for (let y = 0; y < v.h; y++) {
    const row = c.quiet?.filter((z) => (y - v.oy) / v.ky > z.y && (y - v.oy) / v.ky < z.y + z.h) ?? []
    const my = (y - v.oy) / v.ky, cy = Math.floor(my / cell)
    for (let x = 0; x < v.w; x++) {
      const mx = (x - v.ox) / v.kx
      let calm = 1
      if (row.length) for (const z of row) if (mx > z.x && mx < z.x + z.w) calm = 0.16
      let n = tex ? calm * tex(mx / u, my / u, ts, 0.3 + 0.9 * Math.max(Math.abs(mx / c.width - 0.5), Math.abs(my / c.height - 0.5)) ** 2 * 4) * power * sign : 0
      if (co) { const h = hash(Math.floor(mx / cell), cy, c.seed + 5); n += (h - 0.5) * 78 * co * (0.55 + 0.9 * hash(cy, Math.floor(mx / cell), c.seed + 6)) }
      if (pa) {
        // Papier: wolkige Dichte, feine Fasern in zwei Richtungen
        n += (smooth(mx / (3.2 * u), my / (3.2 * u), 11) - 0.5) * 13 * pa
        n += (smooth(mx / (0.9 * u), my / (0.09 * u), 12) - 0.5) * 17 * pa
        n += (smooth(mx / (0.1 * u), my / (0.8 * u), 13) - 0.5) * 17 * pa
      }
      const i = (y * v.w + x) * 4
      px[i] += n; px[i + 1] += n; px[i + 2] += n
    }
  }
  g.putImageData(d, 0, 0)
}

const dotSize = (c: CollageRaster) => (0.4 + (c.look.halftone / 100) * 1.1) * c.u

let scratch: HTMLCanvasElement | null = null, group: HTMLCanvasElement | null = null
/** Wie weit Effekte seitlich über eine Person hinausreichen, in Hundertsteln der kurzen Seite */
export const sideReach = (l: Look) => 6 + l.slices * 0.13 + l.trail * 0.2 + l.glow * 0.08

export function paintFigures(out: CanvasRenderingContext2D, v: View, c: CollageRaster, src: Sources) {
  const { u } = c
  let look = c.look
  const clip = () => { page(out, v); out.beginPath(); out.rect(-50, -50, c.width + 100, c.clipY + 50); out.clip() }
  const staged = !!(look.slices || look.glitch || look.trail)
  for (const f of c.figures) {
    const cut = src.cutout(f.id)
    if (!cut) continue
    look = ownLook(c.look, f)
    const own: CollageRaster = look === c.look ? c : { ...c, look }
    const rad = (f.rot * Math.PI) / 180
    const bw = Math.abs(f.w * Math.cos(rad)) + Math.abs(f.h * Math.sin(rad)), bh = Math.abs(f.w * Math.sin(rad)) + Math.abs(f.h * Math.cos(rad))
    const more = 16 * u
    if ((f.cy + bh / 2 + more) * v.ky + v.oy < 0 || (f.cy - bh / 2 - more) * v.ky + v.oy > v.h) continue
    const local = (t: CanvasRenderingContext2D, dx = 0, dy = 0) => {
      page(t, v)
      t.translate(f.cx + dx, f.cy + dy)
      t.rotate(rad)
      if (f.flip) t.scale(-1, 1)
    }
    out.save()
    clip()
    out.imageSmoothingQuality = 'high'
    let g = out
    if (staged) {
      if (!group || group.width !== v.w || group.height !== v.h) group = canvas(v.w, v.h)
      g = group.getContext('2d', { willReadFrequently: true })!
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, v.w, v.h)
      g.imageSmoothingQuality = 'high'
    }
    const halo = (img: HTMLCanvasElement, dx: number, dy: number, k: number) => {
      local(g, dx, dy)
      const kx = (f.w / (img.width - 2 * cut.shadowPad)) * k, ky = (f.h / (img.height - 2 * cut.shadowPad)) * k
      g.drawImage(img, (-img.width / 2) * kx, (-img.height / 2) * ky, img.width * kx, img.height * ky)
    }
    if (look.glow) {
      const t = cut.tinted(look.glowColor)
      for (const k of [1.02, 1.08, 1.16]) { g.globalAlpha = Math.min(1, 0.25 + look.glow / 130); halo(t, 0, 0, k) }
      g.globalAlpha = 1
    }
    if (look.shadow) {
      g.globalAlpha = 0.5
      halo(cut.shadow, 0.7 * u, 1.3 * u, 1)
      g.globalAlpha = 1
    }
    if (look.outline) {
      const r = (look.outline / 100) * 2.2 * u
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * 2 * Math.PI
        local(g, Math.cos(a) * r, Math.sin(a) * r)
        g.drawImage(cut.shape, -f.w / 2, -f.h / 2, f.w, f.h)
      }
    }
    if (!look.halftone && !look.grain && look.tone !== 'raster') {
      local(g)
      g.drawImage(cut.photo, -f.w / 2, -f.h / 2, f.w, f.h)
    } else {
      const x0 = Math.max(0, Math.floor((f.cx - bw / 2) * v.kx + v.ox) - 1), x1 = Math.min(v.w, Math.ceil((f.cx + bw / 2) * v.kx + v.ox) + 1)
      const y0 = Math.max(0, Math.floor((f.cy - bh / 2) * v.ky + v.oy) - 1), y1 = Math.min(v.h, Math.ceil((f.cy + bh / 2) * v.ky + v.oy) + 1)
      if (x1 > x0 && y1 > y0) {
        if (!scratch || scratch.width !== v.w || scratch.height !== v.h) scratch = canvas(v.w, v.h)
        const t = scratch.getContext('2d', { willReadFrequently: true })!
        t.setTransform(1, 0, 0, 1, 0, 0)
        t.clearRect(0, 0, v.w, v.h)
        t.imageSmoothingQuality = 'high'
        local(t)
        t.drawImage(cut.photo, -f.w / 2, -f.h / 2, f.w, f.h)
        const d = t.getImageData(x0, y0, x1 - x0, y1 - y0)
        if (look.tone === 'raster') raster(d, x0, y0, v, own)
        else {
          if (look.halftone) halftone(d, x0, y0, v, own)
          if (look.grain) grain(d, x0, y0, v, own)
        }
        t.putImageData(d, x0, y0)
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.drawImage(scratch, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0)
      }
    }
    if (staged) compose(out, group!, v, c, f)
    out.restore()
  }
  look = c.look
  const g = out
  if (c.shade) {
    page(g, v)
    const { from, to } = c.shade, gr = g.createLinearGradient(0, from, 0, to)
    for (const [at, a] of [[0, 0], [0.25, 0.16], [0.5, 0.5], [0.75, 0.86], [1, 1]]) gr.addColorStop(at, look.base + Math.round(a * 255).toString(16).padStart(2, '0'))
    g.fillStyle = gr
    g.fillRect(-50, from, c.width + 100, c.height + 50 - from)
  }
  if (c.floor > 0 && c.figures.length) {
    page(g, v)
    const y = c.height - c.floor
    const col = look.gradient ? look.base2 : look.base
    const gr = g.createLinearGradient(0, y, 0, c.height)
    for (const [at, a] of [[0, 0], [0.3, 0.28], [0.6, 0.82], [0.78, 1], [1, 1]]) gr.addColorStop(at, col + Math.round(a * 255).toString(16).padStart(2, '0'))
    g.fillStyle = gr
    g.fillRect(-50, y, c.width + 100, c.floor + 50)
  }
}

/** Fertige Person mit Bewegungsspur, Farbversatz und Schnitten auf das Poster setzen */
function compose(out: CanvasRenderingContext2D, group: HTMLCanvasElement, v: View, c: CollageRaster, f: PlacedFigure) {
  const { look, u } = c
  if (look.glitch) {
    const g = group.getContext('2d', { willReadFrequently: true })!, d = g.getImageData(0, 0, v.w, v.h), s = new Uint8ClampedArray(d.data)
    const by = Math.max(1, Math.round((look.glitch / 100) * 1.7 * u * v.kx))
    for (let y = 0; y < v.h; y++) for (let x = 0; x < v.w; x++) {
      const i = (y * v.w + x) * 4, a = x >= by ? i - by * 4 : -1, b = x + by < v.w ? i + by * 4 : -1
      const ra = a < 0 ? 0 : s[a + 3], ba = b < 0 ? 0 : s[b + 3], m = Math.max(s[i + 3], ra, ba)
      if (!m) continue
      d.data[i] = ra ? s[a] : 0
      d.data[i + 1] = s[i + 3] ? s[i + 1] : 0
      d.data[i + 2] = ba ? s[b + 2] : 0
      d.data[i + 3] = m
    }
    g.putImageData(d, 0, 0)
  }
  out.setTransform(1, 0, 0, 1, 0, 0)
  const put = (dx: number) => {
    if (!look.slices) { out.drawImage(group, dx, 0); return }
    // Streifen in ungleicher Höhe, jeder ein Stück zur Seite versetzt
    const band = 2.1 * u, seed = c.seed * 3 + 71, row = (y: number) => Math.round(y * v.ky + v.oy)
    let k = Math.floor((f.cy - f.h) / band)
    const end = Math.ceil((f.cy + f.h) / band)
    while (k < end) {
      let n = k + 1
      while (n < end && hash(Math.floor(n / 1), 5, seed) > 0.42) n++
      const y0 = Math.max(0, row(k * band)), y1 = Math.min(v.h, row(n * band))
      const h = hash(k, 9, seed)
      const face = f.face && n * band > f.face.from && k * band < f.face.to
      const move = face || hash(k, 7, seed) < 0.3 ? 0 : (h - 0.5) * 2 * (look.slices / 100) * 13 * u
      if (y1 > y0) out.drawImage(group, 0, y0, v.w, y1 - y0, Math.round(move * v.kx) + dx, y0, v.w, y1 - y0)
      k = n
    }
  }
  if (look.trail) {
    const n = 9, dir = c.seed % 2 ? -1 : 1
    for (let i = n; i > 0; i--) {
      out.globalAlpha = 0.2 * (1 - i / (n + 1)) + 0.05
      put(Math.round((i / n) * (look.trail / 100) * 20 * u * v.kx) * dir)
    }
    out.globalAlpha = 1
  }
  put(0)
}

/** Grobes, gerades Druckraster in Grautönen auf abgenutztem Papier, wie ein alter Konzertaushang */
function raster(d: ImageData, x0: number, y0: number, v: View, c: CollageRaster) {
  const p = d.data, { u, look } = c, cell = (0.7 + (look.halftone / 100) * 1.6) * u, px = cell * v.kx, wear = look.grain / 100
  const lo = [36, 35, 35], hi = [206, 203, 198], edge = Math.min(1, Math.max(0.14, 2.4 / px)), fine = 0.07 * u
  // Ist das Raster kleiner als die Bildpunkte, bleibt nur sein Grauwert übrig.
  const show = Math.min(1, Math.max(0, (px - 2) / 2.5)) * 0.86
  const wave = (n: number, at: (i: number) => number) => Float32Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * at(i)) / cell) / 4)
  const wx = wave(d.width, (x) => (x + x0 - v.ox) / v.kx), wy = wave(d.height, (y) => (y + y0 - v.oy) / v.ky)
  for (let y = 0; y < d.height; y++) {
    const my = (y + y0 - v.oy) / v.ky
    for (let x = 0; x < d.width; x++) {
      const i = (y * d.width + x) * 4
      if (!p[i + 3]) continue
      const mx = (x + x0 - v.ox) / v.kx, l = 0.03 + (p[i] / 255) * 0.95
      const e = Math.min(1, Math.max(0, (l - 0.5 + wx[x] + wy[y]) / edge + 0.5))
      const t = l + (e * e * (3 - 2 * e) - l) * show
      let n = (hash(Math.floor(mx / fine), Math.floor(my / fine), c.seed + 31) - 0.5) * 26 * wear
      if (wear) n += grungeAt(mx / u, my / u, c.seed * 31 + 90, 0.35) * wear * (t < 0.5 ? 1 : -0.75)
      for (let k = 0; k < 3; k++) p[i + k] = lo[k] + (hi[k] - lo[k]) * t + n
    }
  }
}

/** Filmkorn: am stärksten in den Mitteltönen, wie bei echtem Film */
function grain(d: ImageData, x0: number, y0: number, v: View, c: CollageRaster) {
  const p = d.data, cell = 0.06 * c.u, amp = (c.look.grain / 100) * 105
  for (let y = 0; y < d.height; y++) {
    const cy = Math.floor((y + y0 - v.oy) / v.ky / cell)
    for (let x = 0; x < d.width; x++) {
      const i = (y * d.width + x) * 4
      if (!p[i + 3]) continue
      const cx = Math.floor((x + x0 - v.ox) / v.kx / cell)
      const l = (p[i] + p[i + 1] + p[i + 2]) / 765
      const n = (hash(cx, cy, c.seed + 21) + hash(cx, cy, c.seed + 22) - 1) * amp * (0.35 + 2.6 * l * (1 - l))
      p[i] += n; p[i + 1] += n; p[i + 2] += n
    }
  }
}

/** Druckraster unter 45°. Punktgröße folgt der Helligkeit an der Rasterstelle. */
function halftone(d: ImageData, x0: number, y0: number, v: View, c: CollageRaster) {
  const { width: w, height: h, data: p } = d
  const src = new Uint8ClampedArray(p)
  const size = dotSize(c) * v.kx, s = Math.SQRT1_2 / size
  const { look } = c
  const dark = look.tone === 'duotone' ? rgb(look.dark) : [12, 12, 12], light = look.tone === 'duotone' ? rgb(look.light) : [246, 246, 244]
  const dl = 0.2126 * dark[0] + 0.7152 * dark[1] + 0.0722 * dark[2], ll = 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2]
  const cells = new Map<number, [number, number, number, number]>()
  const cellAt = (a: number, b: number) => {
    const key = (a + 50000) * 100000 + b + 50000
    let r = cells.get(key)
    if (r) return r
    // Mitte der Rasterzelle zurück in Pixel, dann über ihre Umgebung mitteln
    const cx = ((a - b) * Math.SQRT1_2) * size + v.ox - x0, cy = ((a + b) * Math.SQRT1_2) * size + v.oy - y0
    let n = 0, R = 0, G = 0, B = 0
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const x = Math.round(cx + i * size * 0.3), y = Math.round(cy + j * size * 0.3)
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const q = (y * w + x) * 4, al = src[q + 3] / 255
      R += src[q] * al; G += src[q + 1] * al; B += src[q + 2] * al; n += al
    }
    if (n < 0.05) r = [0, 0, 0, 0]
    else {
      R /= n; G /= n; B /= n
      const lum = Math.min(1, Math.max(0, (0.2126 * R + 0.7152 * G + 0.0722 * B - dl) / Math.max(1, ll - dl)))
      r = [Math.sqrt(1 - lum) * 0.76 * size, R, G, B]
    }
    cells.set(key, r)
    return r
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    if (!p[i + 3]) continue
    const px = x + x0 - v.ox, py = y + y0 - v.oy
    const a = (px + py) * s, b = (py - px) * s
    const ca = Math.round(a), cb = Math.round(b)
    const [r, R, G, B] = cellAt(ca, cb)
    const dist = Math.hypot(a - ca, b - cb) * size
    const k = Math.min(1, Math.max(0, r - dist + 0.5))
    const ink = look.tone === 'farbe' ? [R * 0.72, G * 0.72, B * 0.72] : dark
    for (let q = 0; q < 3; q++) p[i + q] = light[q] + (ink[q] - light[q]) * k
  }
}
