import { CODE_W } from '../music/spotify'
import { inkBox, textToPath } from '../poster/fonts'
import type { SceneItem } from '../poster/types'
import type { Extra } from './types'

/** Frei platzierte Texte und Formen. Alles bleibt Vektor, auch gedreht. */
type Path = Extract<SceneItem, { kind: 'path' }>

const poly = (p: [number, number][]) => 'M' + p.map((v) => v.map((n) => Math.round(n * 1e4) / 1e4).join(' ')).join('L') + 'Z'
const spikes = (n: number, inner: number) => poly(Array.from({ length: n * 2 }, (_, i) => { const a = (i / n) * Math.PI - Math.PI / 2, r = i % 2 ? inner : 1; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number] }))
const K = 0.5523
const circle = (r: number, back = false) => {
  const q = [[0, -r, r * K, -r, r, -r * K, r, 0], [r, 0, r, r * K, r * K, r, 0, r], [0, r, -r * K, r, -r, r * K, -r, 0], [-r, 0, -r, -r * K, -r * K, -r, 0, -r]]
  if (!back) return `M0 ${-r}` + q.map((c) => `C${c[2]} ${c[3]} ${c[4]} ${c[5]} ${c[6]} ${c[7]}`).join('') + 'Z'
  // Gegenläufig, damit die Mitte frei bleibt
  return `M0 ${-r}` + [...q].reverse().map((c) => `C${c[4]} ${c[5]} ${c[2]} ${c[3]} ${c[0]} ${c[1]}`).join('') + 'Z'
}
const box = (x: number, y: number, w: number, h: number) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])
const hole = (x: number, y: number, w: number, h: number) => poly([[x, y], [x, y + h], [x + w, y + h], [x + w, y]])
const heart = 'M0 0.95C-0.35 0.62 -1 0.18 -1 -0.36C-1 -0.72 -0.74 -0.92 -0.48 -0.92C-0.26 -0.92 -0.08 -0.8 0 -0.6C0.08 -0.8 0.26 -0.92 0.48 -0.92C0.74 -0.92 1 -0.72 1 -0.36C1 0.18 0.35 0.62 0 0.95Z'
const bars = () => { let d = '', x = -1.6; for (let i = 0; x < 1.55; i++) { const w = [0.03, 0.07, 0.045, 0.11, 0.03][(i * 7 + 3) % 5]; d += box(x, -0.6, w, 1.2); x += w + [0.04, 0.03, 0.07][(i * 5) % 3] } return d }
/** Klebeband mit gezackten Enden */
const tape = () => {
  const l: [number, number][] = [], r: [number, number][] = []
  for (let i = 0; i <= 8; i++) { const y = -0.36 + (i / 8) * 0.72; l.push([-1.5 + (i % 2 ? 0.07 : 0), y]); r.unshift([1.5 - (i % 2 ? 0.07 : 0), y]) }
  return poly([...l, ...r])
}

export const SHAPES: Record<Exclude<Extra['kind'], 'text'>, { name: string; d: string }> = {
  stern: { name: 'Stern', d: spikes(5, 0.4) },
  funke: { name: 'Funkeln', d: 'M0 -1C0.08 -0.28 0.28 -0.08 1 0C0.28 0.08 0.08 0.28 0 1C-0.08 0.28 -0.28 0.08 -1 0C-0.28 -0.08 -0.08 -0.28 0 -1Z' },
  zacken: { name: 'Zacken', d: spikes(18, 0.8) },
  herz: { name: 'Herz', d: heart },
  blitz: { name: 'Blitz', d: poly([[0.25, -1], [-0.6, 0.15], [-0.08, 0.15], [-0.25, 1], [0.6, -0.2], [0.08, -0.2]]) },
  kreis: { name: 'Kreis', d: circle(1) },
  ring: { name: 'Ring', d: circle(1) + circle(0.86, true) },
  kreuz: { name: 'Kreuz', d: poly([[-1, -0.78], [-0.78, -1], [0, -0.22], [0.78, -1], [1, -0.78], [0.22, 0], [1, 0.78], [0.78, 1], [0, 0.22], [-0.78, 1], [-1, 0.78], [-0.22, 0]]) },
  pfeil: { name: 'Pfeil', d: poly([[-1, -0.12], [0.45, -0.12], [0.45, -0.5], [1, 0], [0.45, 0.5], [0.45, 0.12], [-1, 0.12]]) },
  balken: { name: 'Balken', d: box(-1.5, -0.3, 3, 0.6) },
  band: { name: 'Klebeband', d: tape() },
  rahmen: { name: 'Rahmen', d: box(-1, -1.35, 2, 2.7) + hole(-0.95, -1.3, 1.9, 2.6) },
  code: { name: 'Strichcode', d: bars() },
}

/** Wendet eine Abbildung auf jeden Punkt an und macht aus Q-Kurven C-Kurven, die auch das PDF kennt. */
export function mapPath(d: string, f: (x: number, y: number) => [number, number]): string {
  const n = (v: number) => String(Math.round(v * 1000) / 1000)
  let out = '', cx = 0, cy = 0
  for (const [, c, args] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    if (c === 'Z') { out += 'Z'; continue }
    const v = (args.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number), step = c === 'C' ? 6 : c === 'Q' ? 4 : 2
    for (let i = 0; i < v.length; i += step) {
      let p = v.slice(i, i + step)
      if (c === 'Q') p = [cx + (2 / 3) * (p[0] - cx), cy + (2 / 3) * (p[1] - cy), p[2] + (2 / 3) * (p[0] - p[2]), p[3] + (2 / 3) * (p[1] - p[3]), p[2], p[3]]
      cx = p[p.length - 2]; cy = p[p.length - 1]
      out += (c === 'Q' ? 'C' : c === 'M' && i ? 'L' : c)
      for (let j = 0; j < p.length; j += 2) { const [x, y] = f(p[j], p[j + 1]); out += `${j ? ' ' : ''}${n(x)} ${n(y)}` }
    }
  }
  return out
}

/** Unverdrehte Form um den Nullpunkt mit ihrer Größe */
const shapes = new Map<string, { d: string; w: number; h: number }>()
function shape(e: Extra) {
  const key = e.kind === 'text' ? `${e.font}|${e.text}` : e.kind
  let s = shapes.get(key)
  if (s) return s
  if (e.kind === 'text') {
    const size = 100, lines = (e.text || ' ').split('\n')
    let d = '', w = 0, top = Infinity, end = -Infinity
    const set = lines.map((text, i) => {
      const t = { kind: 'text' as const, role: '', text, font: e.font, size, x: 0, y: i * size * 1.02, w: 0, tracking: 0, tnum: false, fill: '' }
      const b = text.trim() ? inkBox(t) : null
      if (b) { w = Math.max(w, b.w); top = Math.min(top, b.y); end = Math.max(end, b.y + b.h) }
      return { t, b }
    })
    if (!w) return { d: '', w: 1, h: 1 }
    // Zeilen mittig untereinander
    for (const { t, b } of set) if (b) d += textToPath({ ...t, x: -b.x - b.w / 2, y: t.y - (top + end) / 2 })
    s = { d, w, h: end - top }
  } else {
    const d = SHAPES[e.kind].d, v = (d.match(/-?[\d.]+/g) ?? []).map(Number), xs = v.filter((_, i) => !(i % 2)), ys = v.filter((_, i) => i % 2)
    s = { d, w: 2 * Math.max(...xs.map(Math.abs)), h: 2 * Math.max(...ys.map(Math.abs)) }
  }
  if (shapes.size > 200) shapes.clear()
  shapes.set(key, s)
  return s
}

/** Mitte und Größe in Millimetern, ohne Drehung */
export function extraBox(e: Extra, W: number, H: number) {
  const s = shape(e), w = e.s * Math.min(W, H)
  return { cx: e.x * W, cy: e.y * H, w, h: (w * s.h) / s.w }
}

const made = new WeakMap<Extra, { key: string; item: Path }>()
export function extraItem(e: Extra, W: number, H: number): Path | null {
  const key = `${W}x${H}`, old = made.get(e)
  if (old?.key === key) return old.item
  const s = shape(e)
  if (!s.d) return null
  const { cx, cy, w } = extraBox(e, W, H), k = w / s.w, a = (e.rot * Math.PI) / 180, co = Math.cos(a) * k, si = Math.sin(a) * k
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const mm = mapPath(s.d, (x, y) => {
    const p: [number, number] = [cx + x * co - y * si, cy + x * si + y * co]
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1])
    return p
  })
  const q = CODE_W / Math.max(0.01, x1 - x0)
  const item: Path = { kind: 'path', x: x0, y: y0, w: x1 - x0, h: y1 - y0, d: mapPath(mm, (x, y) => [(x - x0) * q, (y - y0) * q]), fill: e.color, deco: true }
  made.set(e, { key, item })
  return item
}
