import { collageScene } from '../collage/templates'
import type { PlacedFigure } from '../collage/types'
import { dress } from './dress'
import { titled } from './titled'
import { assets } from '../lib/assets'
import type { AlbumDoc, ImageAsset, Scene } from './types'
import { TITLE_FONTS, templates } from './templates'

/** Kurze × lange Seite in Millimetern. */
export const FORMATS = [
  { name: 'A4', s: 210, l: 297 }, { name: 'A3', s: 297, l: 420 }, { name: 'A2', s: 420, l: 594 }, { name: 'A1', s: 594, l: 841 },
  { name: '30 × 40', s: 300, l: 400 }, { name: '50 × 70', s: 500, l: 700 }, { name: '61 × 91,5', s: 610, l: 915 },
] as const

export const MIN_MM = 100
export const MAX_MM = 1300
export const BLEED = 3

export const cm = (mm: number) => (mm / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 })

export const formatOf = (w: number, h: number) => FORMATS.find((f) => f.s === Math.min(w, h) && f.l === Math.max(w, h)) ?? null

/** "61,0" → 610; ungültig oder außerhalb der Grenzen → null */
export function parseCm(t: string): number | null {
  if (!/^\s*\d{1,3}([.,]\d)?\d*\s*$/.test(t)) return null
  const mm = Math.round(parseFloat(t.replace(',', '.')) * 10)
  return mm >= MIN_MM && mm <= MAX_MM ? mm : null
}

/** Vorschau und Bedienfeld brauchen dieselbe Collage; gerechnet wird sie nur einmal. */
const collages = new WeakMap<AlbumDoc, Scene>()
function collageFor(doc: AlbumDoc, w: number, h: number): Scene {
  if (w !== doc.width || h !== doc.height) return collageScene(doc, w, h, (id) => assets.get(id))
  let s = collages.get(doc)
  if (!s) collages.set(doc, (s = collageScene(doc, w, h, (id) => assets.get(id))))
  return s
}

export const sceneFor = (doc: AlbumDoc, cover: ImageAsset | null, w = doc.width, h = doc.height): Scene =>
  (doc.mode === 'collage' ? collageFor(doc, w, h) : titled(doc, TITLE_FONTS[doc.template] ?? null, (d) => dress(templates[d.template].layout(d, w, h, cover), d, cover)))

/** Leeres Dokument in der Vorschau mit Platzhaltern zeigen; der Export nutzt das nie. */
export const filled = (doc: AlbumDoc): AlbumDoc =>
  (doc.mode === 'collage' ? (doc.collage.title || doc.collage.figures.length ? doc : { ...doc, collage: { ...doc.collage, title: 'Künstler' } }) : !doc.title && !doc.artist && !doc.tracks.length ? { ...doc, title: 'Albumtitel', artist: 'Künstler' } : doc)

/** Kleinste effektive Auflösung aller Bilder in einer Szene. */
export function effectiveDpi(scene: Scene, get: (id: string) => ImageAsset | undefined): { dpi: number; widthMm: number; px: number } | null {
  let low: { dpi: number; widthMm: number; px: number } | null = null
  const check = (px: number, widthMm: number) => { const dpi = px / (widthMm / 25.4); if (!low || dpi < low.dpi) low = { dpi, widthMm, px: Math.round(px) } }
  for (const i of scene.items) if (i.kind === 'image') { const a = get(i.assetId); if (a) check(a.width * (i.crop?.w ?? 1), i.w) }
  for (const f of scene.collage?.figures ?? []) { const a = get(f.imageId); if (a) check(a.width * f.box.w, f.w) }
  return low
}

export const GOOD_DPI = 200

/** Größtes Standardformat, in dem das Cover noch scharf genug druckt. */
export function largestSharp(doc: AlbumDoc, cover: ImageAsset | null): string | null {
  const wide = doc.width > doc.height
  const fit = [...FORMATS].sort((a, b) => b.s * b.l - a.s * a.l).find((f) => {
    const r = effectiveDpi(sceneFor(doc, cover, wide ? f.l : f.s, wide ? f.s : f.l), (id) => assets.get(id) ?? cover ?? undefined)
    return r && r.dpi >= GOOD_DPI
  })
  return fit ? (fit.name.startsWith('A') ? fit.name : `${fit.name} cm`) : null
}

/** Personen, deren Schnittkante am Papierrand liegt, wachsen minimal, bis die Kante außerhalb des Beschnitts liegt. */
function figureBleed(f: PlacedFigure, W: number, H: number, b: number): PlacedFigure {
  if (Math.abs(f.rot) >= 0.5) return f
  const near = (over: number) => (over > -1 && over < b + 1 ? b + 1 - over : 0)
  const l = near(f.w / 2 - f.cx), t = near(f.h / 2 - f.cy), r = near(f.cx + f.w / 2 - W), d = near(f.cy + f.h / 2 - H)
  if (!l && !r && !d && !t) return f
  const k = Math.max((f.w + l + r) / f.w, (f.h + d + t) / f.h)
  const dw = f.w * (k - 1), dh = f.h * (k - 1)
  return { ...f, w: f.w * k, h: f.h * k, cx: f.cx + (l && !r ? -dw / 2 : r && !l ? dw / 2 : 0), cy: f.cy + (d && !t ? dh / 2 : t && !d ? -dh / 2 : 0) }
}

/** Verlängert alle Flächen, die am Papierrand enden, in den Beschnitt. */
export function withBleed(scene: Scene, b: number): Scene {
  if (!b) return scene
  const { width: W, height: H } = scene
  const collage = scene.collage && { ...scene.collage, figures: scene.collage.figures.map((f) => figureBleed(f, W, H, b)) }
  return {
    ...scene,
    ...(collage && { collage }),
    items: scene.items.map((i) => {
      if (i.kind === 'image') {
        // Randlose Bilder gleichmäßig vergrößern, bis sie den Beschnitt füllen; die innere Kante bleibt stehen.
        const e = 0.01
        const l = i.x <= e ? b : 0, t = i.y <= e ? b : 0, r = i.x + i.w >= W - e ? b : 0, d = i.y + i.h >= H - e ? b : 0
        if (!(l || t || r || d)) return i
        const k = Math.max((i.w + l + r) / i.w, (i.h + t + d) / i.h)
        const w = i.w * k, h = i.h * k
        const x = l && r ? (W - w) / 2 : l ? i.x + i.w - w : r ? i.x : i.x - (w - i.w) / 2
        const y = t && d ? (H - h) / 2 : t ? i.y + i.h - h : d ? i.y : i.y - (h - i.h) / 2
        return { ...i, x, y, w, h }
      }
      if (i.kind !== 'rect' || !i.fill) return i
      const l = i.x <= 0 ? b : 0, t = i.y <= 0 ? b : 0
      const r = i.x + i.w >= W ? b : 0, d = i.y + i.h >= H ? b : 0
      return { ...i, x: i.x - l, y: i.y - t, w: i.w + l + r, h: i.h + t + d }
    }),
  }
}
