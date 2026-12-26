import type { Colors } from './color'
import { contrast } from './color'
import { measure } from './fonts'
import type { FontKey, ImageAsset, SceneItem } from './types'

/** Gemeinsame Bausteine aller Vorlagen. */
export function builder(W: number, H: number, c: Colors) {
  const items: SceneItem[] = [{ kind: 'rect', x: 0, y: 0, w: W, h: H, fill: c.paper }]
  const u = Math.min(W, H) / 100
  return {
    items, u,
    text(role: string, text: string, x: number, y: number, size: number, font: FontKey, fill: string, o: { tracking?: number; tnum?: boolean; right?: boolean; up?: boolean } = {}) {
      const tracking = o.tracking ?? 0, tnum = o.tnum ?? false
      const w = measure(text, font, size, tracking, tnum)
      items.push({ kind: 'text', role, text, x: o.right ? x - w : x, y, size, font, fill, tracking, tnum, w, ...(o.up ? { up: true } : {}) })
    },
    /** Setzt das Cover unbeschnitten in ein Quadrat und gibt die wirkliche Fläche zurück. */
    cover(img: ImageAsset | null, x: number, y: number, box: number) {
      if (!img) { items.push({ kind: 'rect', x, y, w: box, h: box, fill: c.blank }); return { w: box, h: box } }
      const k = box / Math.max(img.width, img.height)
      const w = img.width * k, h = img.height * k
      items.push({ kind: 'image', x, y, w, h, assetId: img.id })
      if (img.lightEdge && !c.merged && contrast(c.paper, '#ffffff') < 1.2) items.push({ kind: 'rect', x, y, w, h, stroke: '#d8d8d6', strokeWidth: 0.08 * u })
      return { w, h }
    },
    /** Spotify-Code, falls eingeschaltet; Seitenverhältnis fest 6 : 1. */
    code(d: string, x: number, bottom: number, w: number) {
      items.push({ kind: 'path', x, y: bottom - w / 6, w, h: w / 6, d, fill: c.ink })
    },
    chips(colors: string[], x: number, y: number, size: number, gap: number) {
      colors.forEach((fill, i) => {
        const line = contrast(fill, c.paper) < 1.25 ? { stroke: c.muted, strokeWidth: 0.08 * u } : {}
        items.push({ kind: 'rect', x: x + i * (size + gap), y, w: size, h: size, fill, ...line })
      })
    },
  }
}
