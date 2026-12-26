import type { ImageAsset } from '../poster/types'
import { untangle } from './untangle'
import { shapeOf } from './silhouette'
import { rng } from './noise'
import type { Collage, CollageKey, Figure, Placement } from './types'

export interface Area { W: number; H: number; u: number; /** Oberkante für den Kopf der Hauptfigur */ top: number; /** Linie, auf der die Körper enden */ base: number; /** Ohne Titel darf die Hauptfigur größer werden */ big?: boolean }

export type AssetInfo = (id: string) => Pick<ImageAsset, 'width' | 'height'> | undefined

/** Seitenverhältnis der freigestellten Person */
export function aspect(f: Figure, info: AssetInfo) {
  const a = info(f.imageId)
  return a ? (f.box.w * a.width) / (f.box.h * a.height) : 0.7
}

const strength = (f: Figure, info: AssetInfo) => { const a = info(f.imageId); return a ? f.box.w * a.width * f.box.h * a.height : 0 }

/** Reihenfolge: Hauptfigur zuerst. Jeder Wurf rückt eine andere Person nach vorn. */
export function castOrder(c: Collage, info: AssetInfo): Figure[] {
  // Sind alle Gesichter bekannt, führt das am nächsten aufgenommene: Es druckt am schärfsten.
  const faces = c.figures.every((f) => f.face), weight = (f: Figure) => (faces ? f.face!.h * (info(f.imageId)?.height ?? 1) : strength(f, info))
  const byStrength = [...c.figures].sort((a, b) => weight(b) - weight(a))
  if (byStrength.length < 2) return byStrength
  const r = rng(c.seed + 1)
  const main = byStrength.find((f) => f.id === c.mainId) ?? byStrength[c.seed % byStrength.length]
  const rest = byStrength.filter((f) => f !== main)
  if (c.seed) rest.sort((a, b) => a.id.localeCompare(b.id)).forEach((_, i) => { const j = i + Math.floor(r() * (rest.length - i)); [rest[i], rest[j]] = [rest[j], rest[i]] })
  return [main, ...rest]
}

/** Größe und Lage der Hauptfigur: Kopf an der Oberkante, angeschnittener Körper auf der Grundlinie. */
function placeMain(f: Figure, a: number, ar: Area, maxW: number, cx: number, r: () => number) {
  const { W, base, top } = ar
  let h = (base - top) * (0.96 + r() * 0.07)
  // Ganzkörperfotos rücken näher heran, die Beine laufen unten aus dem Bild.
  const near = f.face ? Math.min(1.55, Math.max(1, 0.2 / shapeOf(f).head.h)) : 1
  if (near > 1) { h *= near; maxW *= near }
  // Beidseitig angeschnittene Fotos laufen über die ganze Breite, dann sieht man keine Schnittkante.
  if (f.cut.l && f.cut.r && W / a <= (base - top) * 1.25 && W / a >= (base - top) * 0.6) h = (W * 1.01) / a
  else h = Math.min(h, maxW / a)
  const w = h * a
  if (f.cut.l && !f.cut.r) cx = Math.min(cx, w / 2 - 0.004 * W)
  else if (f.cut.r && !f.cut.l) cx = Math.max(cx, W - w / 2 + 0.004 * W)
  else cx = Math.min(Math.max(cx, w * 0.42), W - w * 0.42)
  return { h, w, cx, cy: near > 1 ? Math.max(base - h / 2, Math.min(top + h / 2, base + h * 0.2)) : base - h / 2 + (f.cut.b ? 0.004 * h : -0.01 * h) }
}

const memo = new Map<string, Record<string, Placement>>()

/** Anordnen und danach entwirren, bis alle Gesichter frei sind. */
export function compose(c: Collage, key: CollageKey, ar: Area, info: AssetInfo): Record<string, Placement> {
  if (!c.figures.length) return {}
  const id = JSON.stringify([key, c.seed, c.mainId, ar, c.figures.map((f) => [f.id, aspect(f, info), strength(f, info), f.cut, f.sil])])
  let out = memo.get(id)
  if (!out) {
    out = untangle(c.figures, arrange(c, key, ar, info), castOrder(c, info)[0].id, key, ar, info)
    if (memo.size > 300) memo.clear()
    memo.set(id, out)
  }
  return out
}

function arrange(c: Collage, key: CollageKey, ar: Area, info: AssetInfo): Record<string, Placement> {
  const cast = castOrder(c, info)
  const out: Record<string, Placement> = {}
  if (!cast.length) return out
  const { W, H, u } = ar
  const min = Math.min(W, H)
  const r = rng(c.seed * 31 + 7)
  const n = cast.length
  const dir = r() < 0.5 ? 1 : -1
  const wide = W > H
  const put = (f: Figure, cx: number, cy: number, h: number, rot: number, z: number) => { out[f.id] = { x: cx / W, y: cy / H, s: h / min, rot, flip: false, z } }

  if (key === 'reihe') {
    // Alle nebeneinander, die Hauptfigur in der Mitte und vorn. Große Gruppen stehen in mehreren Reihen gestaffelt.
    const per = wide ? 5 : 3
    const lines = n <= per + 1 ? 1 : Math.ceil(n / per)
    const avail = ar.base - ar.top
    const front = cast.slice(0, lines === 1 ? n : Math.ceil(n / lines))
    const groups = [front]
    const others = cast.slice(front.length)
    for (let l = 1; l < lines; l++) groups.push(others.splice(0, Math.ceil(others.length / (lines - l))))
    let z = n, reach = avail
    groups.forEach((group, row) => {
      const k = group.length, step = W / k
      const mid = Math.floor((k - 1) / 2 + (k % 2 ? 0 : r()))
      const order = [mid, ...group.map((_, i) => i).filter((i) => i !== mid).sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid) || (p - q) * dir)]
      // Links angeschnittene Personen an den linken Rand, rechts angeschnittene an den rechten
      const free = order.slice(1)
      const slot = group.map((f, i) => {
        if (!i) return order[0]
        const want = f.cut.l && !f.cut.r ? Math.min(...free) : f.cut.r && !f.cut.l ? Math.max(...free) : free[0]
        free.splice(free.indexOf(want), 1)
        return want
      })
      const base = ar.base - row * Math.min(avail * (0.62 / lines), reach * 0.52)
      const room = lines === 1 ? avail : avail * 0.62
      group.forEach((f, i) => {
        const a = aspect(f, info), lead = row === 0 && i === 0
        let h = Math.sqrt((Math.min(room * 0.92, (step * 1.75) / 0.75) ** 2 * 0.75) / a) * (lead ? 1.06 : 0.9 + r() * 0.12)
        h = Math.min(h, room * (lead ? 1 : 0.95), (step * (k === 1 ? 0.98 : 2.1)) / a)
        if (row === 0) reach = i ? Math.min(reach, h) : h
        const w = h * a
        let cx = (slot[i] + 0.5) * step
        if (k > 1) {
          cx = Math.min(Math.max(cx, w * 0.36), W - w * 0.36)
          if (f.cut.l && !f.cut.r && slot[i] === 0) cx = Math.min(cx, w / 2)
          if (f.cut.r && !f.cut.l && slot[i] === k - 1) cx = Math.max(cx, W - w / 2)
        } else if (f.cut.r && !f.cut.l) cx = W - w / 2
        else if (f.cut.l && !f.cut.r) cx = w / 2
        put(f, cx, base - h / 2 + (f.cut.b ? 0.004 * h : 0), h, 0, z--)
      })
    })
    return out
  }

  const spread = { buehne: 0.1, fragment: 0, sonne: 0.06, echo: 0.09, reihe: 0, plakat: 0.06, kopie: 0.05, raster: 0, glut: 0.05, schnitt: 0.05, nebel: 0.06 }[key]
  const m = cast[0], am = aspect(m, info)
  const shift = (n > 1 ? 0.03 + r() * spread : (r() - 0.5) * spread) * dir

  if (key === 'fragment') {
    // Ausgeschnittene Teile, verteilt und leicht gekippt. Der Titel unten bleibt frei.
    const { base } = ar
    const side = dir < 0 ? 0.37 : 0.63
    const hm = Math.min(base * (n === 1 ? 0.9 : 0.74), (W * (wide ? 0.46 : n === 1 ? 0.9 : 0.72)) / am) * (0.96 + r() * 0.06)
    const cy = Math.max(base * (n === 1 ? 0.54 : 0.44), hm / 2 + 0.03 * H)
    put(m, W * (n === 1 ? 0.5 + 0.04 * dir : side), cy, hm, (r() - 0.5) * 5, n)
    const far = side < 0.5 ? 1 : -1
    const at = (x: number) => (far > 0 ? x : 1 - x)
    const spots = wide
      ? [[at(0.78), 0.68], [at(0.1), 0.74], [at(0.66), 0.26], [at(0.92), 0.28], [at(0.5), 0.84], [at(0.08), 0.28], [at(0.93), 0.84]]
      : [[at(0.76), 0.83], [at(0.24), 0.87], [at(0.84), 0.2], [at(0.86), 0.5], [at(0.5), 0.92], [at(0.1), 0.6], [at(0.5), 0.12]]
    cast.slice(1).forEach((f, i) => {
      const a = aspect(f, info), [sx, sy] = spots[i % spots.length]
      const area = Math.sqrt(((0.075 - Math.min(i, 4) * 0.01) * W * base) / a) * (0.92 + r() * 0.2)
      const h = Math.min(area, base * 0.42), w = h * a
      put(f, Math.min(Math.max(W * (sx + (r() - 0.5) * 0.06), w * 0.46), W - w * 0.46), Math.min(base * (sy + (r() - 0.5) * 0.04), base - h * 0.4), h, (r() - 0.5) * 16, i === 0 ? n + 1 : n - 1 - i)
    })
    return out
  }

  const crowd = n > 3
  /** Vorlagen mit weicher Bodenkante: hier dürfen Personen auch höher stehen */
  const soft = key === 'buehne' || key === 'plakat' || key === 'glut' || key === 'nebel'
  const main = placeMain(m, am, crowd ? { ...ar, top: ar.top + (ar.base - ar.top) * 0.08 } : ar, W * (crowd ? (wide ? 0.42 : 0.72) : wide ? (n === 1 ? 0.7 : 0.52) : soft ? (n === 1 ? 1.12 : 0.98) : n === 1 || ar.big ? 0.98 : 0.8), W * (0.5 + shift), r)
  put(m, main.cx, main.cy, main.h, 0, n)
  const mainTop = main.cy - main.h / 2
  const area = main.h * main.w, heads = cast.every((f) => f.face)
  cast.slice(1).forEach((f, i) => {
    const a = aspect(f, info)
    const side = i % 2 ? dir : -dir
    const rank = Math.floor(i / 2)
    const factor = [0.72, 0.6, 0.52, 0.46][Math.min(rank, 3)] * (0.95 + r() * 0.12)
    let h = Math.sqrt((factor ** 2 * area) / a)
    if (heads) {
      // Gesichter in ähnlicher Größe wirken wie ein gemeinsames Bild, egal wie nah jedes Foto aufgenommen ist.
      h = (main.h * shapeOf(m).head.h * [0.84, 0.72, 0.64, 0.58][Math.min(rank, 3)]) / shapeOf(f).head.h
      h = Math.min(h, (ar.base - ar.top) * 1.05, (W * (wide ? 0.5 : 0.78)) / a)
    } else h = Math.min(h, (ar.base - ar.top) * 0.86, (W * (wide ? 0.42 : 0.6)) / a)
    /** Nahaufnahme, die unten abgeschnitten ist: steht vorn auf der Grundlinie, statt in der Luft zu hängen */
    const bust = heads && f.cut.b && shapeOf(f).head.h > 0.36
    if (bust) h = Math.min(h * 1.3, (W * (wide ? 0.4 : 0.6)) / a)
    const w = h * a
    // Versetzt hinter der Schulter; je weiter hinten, desto weiter außen
    let cx = main.cx + side * (main.w * 0.36 + w * 0.2 + rank * (wide ? 0.12 : 0.03) * W + r() * 0.03 * W)
    // Quer bleibt die Gruppe zusammen, statt an die Ränder zu rutschen.
    if (wide && !soft) { /* frei neben der Hauptfigur */ } else if (side < 0 && f.cut.l && !f.cut.r) cx = Math.min(cx, w / 2)
    else if (side > 0 && f.cut.r && !f.cut.l) cx = Math.max(cx, W - w / 2)
    cx = Math.min(Math.max(cx, w * 0.3), W - w * 0.3)
    const lift = soft ? 0.03 + r() * 0.1 + rank * 0.05 : 0
    let cy = mainTop + (ar.base - mainTop) * (lift + (soft ? 0 : 0.12 + r() * 0.1)) + h / 2
    // Wo keine weiche Bodenkante liegt, stehen alle auf derselben Linie.
    if (!soft || bust || cy + h / 2 > ar.base) cy = ar.base - h / 2 + (f.cut.b ? 0.004 * h : 0)
    // Weitere Reihen stehen höher, damit alle Gesichter zu sehen sind.
    if (rank && !wide && !bust) cy = Math.max(cy - rank * h * 0.62, mainTop + h * 0.42)
    put(f, cx, Math.max(cy, h / 2 + 2 * u), h, 0, bust ? n + 1 + i : n - 1 - i)
  })
  return out
}
