import type { Figure } from './types'

/** Umriss als 16 × 16 Raster, zeilenweise als Hexzahlen. So weiß die Anordnung, was eine Person wirklich verdeckt. */
export const N = 16

export interface Shape { rows: number[]; head: { x: number; y: number; w: number; h: number } }

const DEFAULT = Array.from({ length: N }, (_, y) => {
  const half = y < 1 ? 1.5 : y < 6 ? 2.6 : y < 8 ? 5 : 7
  return Array.from({ length: N }, (_, x) => (Math.abs(x - 7.5) < half ? 1 << x : 0)).reduce((a, b) => a | b, 0)
})
const cache = new Map<string, Shape>()

export function shapeOf(f: Figure): Shape {
  const sil = f.sil ?? '', key = sil + (f.face ? JSON.stringify([f.face, f.box]) : '')
  const hit = cache.get(key)
  if (hit) return hit
  const rows = sil.length === N * 4 ? Array.from({ length: N }, (_, i) => parseInt(sil.slice(i * 4, i * 4 + 4), 16)) : DEFAULT
  const s = { rows, head: f.face ? headFrom(f.face, f.box) : headOf(rows) }
  cache.set(key, s)
  return s
}

/** Kopf samt Haaren aus dem erkannten Gesicht, relativ zum Umriss */
function headFrom(q: NonNullable<Figure['face']>, b: Figure['box']) {
  const w = (q.w * 1.35) / b.w, h = (q.h * 1.5) / b.h
  const top = Math.max(0, (q.y - q.h * 0.4 - b.y) / b.h)
  return { x: Math.min(1, Math.max(0, (q.x + q.w / 2 - b.x) / b.w)), y: top + h / 2, w, h }
}

export const encode = (rows: number[]) => rows.map((r) => r.toString(16).padStart(4, '0')).join('')

/** Der Kopf reicht von oben bis dorthin, wo der Umriss zu den Schultern breit wird. */
function headOf(rows: number[]) {
  const span = rows.map((r) => {
    let a = -1, b = -1
    for (let x = 0; x < N; x++) if (r >> x & 1) { if (a < 0) a = x; b = x }
    return a < 0 ? null : [a, b + 1]
  })
  const first = span.findIndex(Boolean)
  if (first < 0) return { x: 0.5, y: 0.2, w: 0.4, h: 0.4 }
  let l = span[first]![0], r = span[first]![1], end = first + 1
  for (; end < Math.min(N, first + 9); end++) {
    const s = span[end]
    if (!s) break
    if (end > first + 2 && s[1] - s[0] > (r - l) * 1.45) break
    l = Math.min(l, s[0]); r = Math.max(r, s[1])
  }
  return { x: (l + r) / 2 / N, y: (first + end) / 2 / N, w: (r - l) / N, h: (end - first) / N }
}
