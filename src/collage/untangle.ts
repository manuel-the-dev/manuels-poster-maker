import type { Area, AssetInfo } from './compose'
import { aspect } from './compose'
import { N, shapeOf } from './silhouette'
import type { CollageKey, Figure, Placement } from './types'

const PTS = [[0, 0], [-0.33, -0.2], [0.33, -0.2], [-0.33, 0.25], [0.33, 0.25], [0, -0.38], [0, 0.38], [0, 0.2], [0, -0.2]]

/** Anteil jedes Kopfes, der frei zu sehen ist: im Papier und nicht hinter einer anderen Person. */
export function headVisibility(figs: Figure[], p: Record<string, Placement>, W: number, H: number, info: AssetInfo): Record<string, number> {
  const min = Math.min(W, H)
  const b = figs.map((f) => {
    const q = p[f.id], h = q.s * min
    return { f, q, w: h * aspect(f, info), h, cx: q.x * W, cy: q.y * H, s: shapeOf(f), c: Math.cos((q.rot * Math.PI) / 180), n: Math.sin((q.rot * Math.PI) / 180) }
  })
  return Object.fromEntries(b.map((a) => {
    let free = 0
    for (const [px, py] of PTS) {
      let u = (a.s.head.x + px * a.s.head.w - 0.5) * a.w
      const v = (a.s.head.y + py * a.s.head.h - 0.5) * a.h
      if (a.q.flip) u = -u
      const x = a.cx + u * a.c - v * a.n, y = a.cy + u * a.n + v * a.c
      if (x < 0 || y < 0 || x > W || y > H) continue
      if (b.some((o) => {
        if (o === a || o.q.z <= a.q.z) return false
        const dx = x - o.cx, dy = y - o.cy
        let ou = (dx * o.c + dy * o.n) / o.w
        const ov = (-dx * o.n + dy * o.c) / o.h + 0.5
        if (o.q.flip) ou = -ou
        ou += 0.5
        return ou >= 0 && ov >= 0 && ou < 1 && ov < 1 && !!(o.s.rows[Math.floor(ov * N)] >> Math.floor(ou * N) & 1)
      })) continue
      free++
    }
    return [a.f.id, free / PTS.length]
  }))
}

/** Vergrößert die ganze Gruppe gemeinsam, bis sie den Platz nach oben ausfüllt; Köpfe bleiben im Papier. */
function fill(figs: Figure[], p: Record<string, Placement>, ar: Area, info: AssetInfo) {
  const { W, H } = ar, min = Math.min(W, H)
  const tops = figs.map((f) => p[f.id].y * H - (p[f.id].s * min) / 2)
  const base = Math.max(...figs.map((f) => p[f.id].y * H + (p[f.id].s * min) / 2))
  const heads = figs.map((f) => { const q = p[f.id], s = shapeOf(f), w = q.s * min * aspect(f, info), c = q.x * W + (s.head.x - 0.5) * w * (q.flip ? -1 : 1); return [c - s.head.w * w * 0.42, c + s.head.w * w * 0.42] })
  const l = Math.min(...heads.map((h) => h[0])), r = Math.max(...heads.map((h) => h[1]))
  const k = Math.min((base - ar.top) / Math.max(1, base - Math.min(...tops)), (W * 0.97) / Math.max(1, r - l), 1.7)
  if (k < 1.02) return
  // Um die Mitte der Köpfe vergrößern und diese in die Seite rücken
  const mid = (l + r) / 2, half = ((r - l) / 2) * k, to = Math.min(Math.max(mid, half + W * 0.015), W - half - W * 0.015)
  for (const f of figs) { const q = p[f.id]; q.x = (to + (q.x * W - mid) * k) / W; q.y = (base - (base - q.y * H) * k) / H; q.s *= k }
}

/**
 * Rückt, vergrößert oder verkleinert Personen in kleinen Schritten, bis alle Gesichter frei sind.
 * Wer auf der Grundlinie steht, bleibt dort stehen.
 */
export function untangle(figs: Figure[], start: Record<string, Placement>, mainId: string, key: CollageKey, ar: Area, info: AssetInfo): Record<string, Placement> {
  const { W, H } = ar, min = Math.min(W, H)
  if (figs.length < 2) return start
  const free = key === 'fragment'
  const p = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, { ...v }]))
  const heads = figs.every((f) => f.face)
  const size = (id: string, q: Placement) => { const f = figs.find((x) => x.id === id)!; return (q.s * min) ** 2 * (heads ? shapeOf(f).head.h ** 2 : aspect(f, info)) }
  const score = () => {
    const vis = headVisibility(figs, p, W, H, info)
    let s = 0
    for (const f of figs) {
      const q = p[f.id], o = start[f.id]
      s += Math.min(vis[f.id], 0.95) * 4 + (f.id === mainId ? vis[f.id] * 2 : 0)
      s -= Math.abs(Math.log(q.s / o.s)) * (f.id === mainId ? 0.9 : 0.7) + Math.abs(q.x - o.x) * 1.1 + Math.abs(q.y - o.y) * 0.8
      // Köpfe nicht über den vorgesehenen Bereich hinaus schieben
      const top = q.y * H - (q.s * min) / 2
      s -= Math.max(0, ar.top - 0.02 * H - top) / H * 14
    }
    return s
  }
  let best = score()
  const main = size(mainId, p[mainId])
  /** Ganz verdeckte Gesichter finden mit kleinen Schritten nicht heraus: freie Plätze gezielt ausprobieren. */
  const jump = () => {
    const vis = headVisibility(figs, p, W, H, info)
    for (const f of figs) {
      if (f.id === mainId || vis[f.id] > 0.55) continue
      const was = p[f.id], bottom = was.y * H + (was.s * min) / 2
      let keep = was
      for (const k of [1, 0.8, 0.62]) for (let x = 0.1; x < 0.95; x += 0.1) for (const up of [0, 0.12, 0.24, 0.36]) {
        const s = was.s * k, hw = (s * min * aspect(f, info)) / 2 / W
        if (s < 0.12 || x < hw * 0.55 || x > 1 - hw * 0.55) continue
        p[f.id] = { ...was, x, s, y: (bottom - (s * min) / 2) / H - up }
        const v = score()
        if (v > best + 1e-6) { best = v; keep = p[f.id] }
      }
      p[f.id] = keep
    }
  }
  for (let step = 0, w = 0.08; step < 14; step++) {
    if (step === 5 || step === 10) jump()
    let moved = false
    for (const f of figs) {
      const isMain = f.id === mainId
      const base = p[f.id].y * H + (p[f.id].s * min) / 2
      const tries: ((q: Placement) => Placement)[] = [
        (q) => ({ ...q, x: q.x + w }), (q) => ({ ...q, x: q.x - w }),
        ...[1 + w * 1.4, 1 - w * 1.2].flatMap((k) => [0, w, -w].map((dx) => (q: Placement) => ({ ...q, x: q.x + dx, s: q.s * k, y: (base - (q.s * k * min) / 2) / H }))),
        ...(free || !isMain ? [(q: Placement) => ({ ...q, y: q.y - w * 0.7 }), (q: Placement) => ({ ...q, y: q.y - w * 0.7, x: q.x + w }), (q: Placement) => ({ ...q, y: q.y - w * 0.7, x: q.x - w })] : []),
        ...(free ? [(q: Placement) => ({ ...q, y: q.y + w * 0.7 })] : []),
      ]
      let keep = p[f.id]
      for (const t of tries) {
        const q = t(p[f.id]), hw = (q.s * min * aspect(f, info)) / 2 / W
        if (q.x < hw * 0.55 || q.x > 1 - hw * 0.55 || q.s < 0.12) continue
        if (q.y * H + (q.s * min) / 2 > Math.max(base, ar.base) + 0.01 * H) continue
        if (key !== 'reihe' && !heads && !isMain && size(f.id, q) > main * 0.8 * (p[mainId].s / start[mainId].s) ** 2) continue
        if (key !== 'reihe' && isMain && q.s < start[f.id].s * 0.72) continue
        const was = p[f.id]
        p[f.id] = q
        const s = score()
        if (s > best + 1e-6) { best = s; keep = q; moved = true }
        p[f.id] = was
      }
      p[f.id] = keep
    }
    if (!moved) { if (w < 0.02 && step > 10) break; w *= 0.6 }
  }
  if (key !== 'fragment') fill(figs, p, ar, info)
  // Die Hauptfigur bleibt die größte.
  if (key !== 'reihe' && !heads) for (const f of figs) {
    const q = p[f.id], k = size(mainId, p[mainId]) / size(f.id, q)
    if (f.id !== mainId && k < 1) { const bottom = q.y * H + (q.s * min) / 2; q.s *= Math.sqrt(k); q.y = (bottom - (q.s * min) / 2) / H }
  }
  return p
}
