import { assets } from '../lib/assets'
import { canvas, makeCutout, type Cutout } from './cutout'
import type { Sources } from './paint'
import type { CollageRaster } from './types'

/**
 * Verkleinerte Fassungen nur für den Bildschirm. Der Export rechnet immer neu aus den Originalen.
 * Vorlagenbilder und die Vorschau während des Ziehens nehmen eine noch kleinere Stufe.
 */
const SMALL = 420
const levels = { big: { bitmaps: new Map<string, ImageBitmap>(), cutouts: new Map<string, Cutout>(), max: 40 }, small: { bitmaps: new Map<string, ImageBitmap>(), cutouts: new Map<string, Cutout>(), max: 160 } }
const loading = new Map<string, Promise<unknown>>()

const keyOf = (c: CollageRaster, i: number) => {
  const f = c.figures[i], l = c.look
  return [f.imageId, f.maskId, f.box.x, f.box.y, f.box.w, f.box.h, f.lo, f.hi, f.mid, JSON.stringify(f.fade), JSON.stringify(f.fx), l.tone, l.dark, l.light, l.contrast, l.outlineColor].join('|')
}

const missing = (c: CollageRaster) => [...new Set([c.ground?.imageId ?? null, ...c.figures.flatMap((f) => [f.imageId, f.maskId])])].filter((id): id is string => !!id && !levels.small.bitmaps.has(id) && assets.has(id))

function fetchBoth(id: string) {
  let p = loading.get(id)
  if (!p) {
    p = (async () => {
      const big = await createImageBitmap(await (await fetch(assets.get(id)!.previewUrl)).blob())
      const k = Math.min(1, SMALL / Math.max(big.width, big.height)), c = canvas(big.width * k, big.height * k), g = c.getContext('2d')!
      g.imageSmoothingQuality = 'high'
      g.drawImage(big, 0, 0, c.width, c.height)
      levels.big.bitmaps.set(id, big)
      levels.small.bitmaps.set(id, await createImageBitmap(c))
    })().finally(() => loading.delete(id))
    loading.set(id, p)
  }
  return p
}

/** ready ist null, sobald alle Bilder da sind; sonst abwarten und neu zeichnen. */
export function previewSources(c: CollageRaster, level: 'big' | 'small' = 'big'): { src: Sources; ready: Promise<unknown> | null } {
  const miss = missing(c), { bitmaps, cutouts, max } = levels[level]
  return {
    ready: miss.length ? Promise.all(miss.map(fetchBoth)) : null,
    src: {
      image: (id) => bitmaps.get(id) ?? null,
      cutout: (id) => {
        const i = c.figures.findIndex((f) => f.id === id), f = c.figures[i]
        const img = bitmaps.get(f.imageId), mask = f.maskId ? bitmaps.get(f.maskId) : null
        if (!img || (f.maskId && !mask)) return null
        const key = keyOf(c, i)
        let cut = cutouts.get(key)
        // Zuletzt Benutztes bleibt, das Älteste fliegt raus.
        if (cut) cutouts.delete(key)
        else {
          if (cutouts.size >= max) cutouts.delete(cutouts.keys().next().value!)
          cut = makeCutout(img, mask ?? null, f, c.look)
        }
        cutouts.set(key, cut)
        return cut
      },
    },
  }
}

/** Alles, was den gerechneten Untergrund bestimmt */
export const groundKey = (c: CollageRaster, w: number, h: number) =>
  JSON.stringify([w, h, c.width, c.look.base, c.look.base2, c.look.gradient, c.look.paper, c.look.coarse, c.patches, c.seed, c.ground, c.quiet, !c.ground?.imageId || levels.small.bitmaps.has(c.ground.imageId)])
