import { describe, expect, it } from 'vitest'
import '../poster/testkit'
import { capHeight, measure } from '../poster/fonts'
import { emptyDoc } from '../store'
import { headVisibility } from './untangle'
import type { AlbumDoc, ImageAsset, SceneItem } from '../poster/types'
import { collageScene, freeze } from './templates'
import type { Collage, CollageKey, Figure } from './types'

const sizes: Record<string, { width: number; height: number }> = {
  hoch: { width: 1600, height: 2400 }, quer: { width: 3000, height: 2000 }, ganz: { width: 800, height: 3000 },
}
export const info = (id: string) => sizes[id.split('-')[0]] as ImageAsset
const fig = (i: number): Figure => ({
  id: `f${i}`, imageId: `${Object.keys(sizes)[i % 3]}-${i}`, maskId: 'm', box: { x: 0.1, y: 0.05, w: 0.8, h: 0.95 },
  cut: { l: i % 4 === 1, r: i % 4 === 2, t: false, b: i % 3 !== 2 }, lo: 0, hi: 1,
})
export const make = (c: Partial<Collage>, n: number, width = 500, height = 700): AlbumDoc => ({
  ...emptyDoc, mode: 'collage', width, height, collage: { ...emptyDoc.collage, title: 'Souly', figures: Array.from({ length: n }, (_, i) => fig(i)), ...c },
})
const formats = [[210, 297], [297, 210], [500, 700], [700, 500], [610, 915], [915, 610], [300, 300], [200, 1000], [1000, 200]]
const texts = {
  leer: { title: '', sub: '', text: '' },
  kurz: { title: 'Ö', sub: 'Live', text: '' },
  normal: { title: 'Souly', sub: 'Live in Berlin 2026', text: 'Neues Album\nAb Freitag überall' },
  lang: { title: 'Die unglaublich lange Geschichte vom Übermütigen Straßenmusikanten', sub: 'Mit Gästen aus Zürich, Wien und Hamburg, Sonntag 12. September 2027', text: 'Einlass ab 18 Uhr. Karten gibt es an der Abendkasse und online. '.repeat(4) },
  wort: { title: 'Donaudampfschifffahrtsgesellschaftskapitän', sub: '', text: 'x' },
}


/** Je Hälfte eine Testdatei, damit sie parallel laufen. */
export const checkCollage = (keys: CollageKey[]) => describe.each(keys)('Collage %s', (template) => {
  it.each(formats)('%i × %i: Texte bleiben im Satzspiegel, alle Personen sind zu sehen', (W, H) => {
    for (const [name, t] of Object.entries(texts)) for (const n of [0, 1, 2, 3, 5, 9]) for (const seed of [0, 1, 2, 5]) {
      const s = collageScene(make({ template, seed, ...t }, n, W, H), W, H, info)
      const m = 6.5 * Math.min(W, H) / 100, at = `${name} n=${n} seed=${seed}`
      for (const i of s.items as SceneItem[]) {
        if (i.kind !== 'text') continue
        expect(i.size, at).toBeGreaterThan(0)
        const w = measure(i.text, i.font, i.size, i.tracking)
        if (i.up) {
          expect(i.x - i.size * capHeight(i.font), at + i.text).toBeGreaterThanOrEqual(m - 0.1)
          expect(i.x, at + i.text).toBeLessThanOrEqual(W - m + 0.1)
          expect(i.y - w, at + i.text).toBeGreaterThanOrEqual(m - 0.1)
          expect(i.y, at + i.text).toBeLessThanOrEqual(H - m + 0.1)
          continue
        }
        expect(i.x, at + i.text).toBeGreaterThanOrEqual(m - 0.1)
        expect(i.x + w, at + i.text).toBeLessThanOrEqual(W - m + 0.02 * i.size + 0.1)
        expect(i.y, at + i.text).toBeLessThanOrEqual(H - m + 0.1)
        expect(i.y - i.size * capHeight(i.font) * 0.98, at + i.text).toBeGreaterThanOrEqual(m * 0.8)
      }
      const c = s.collage!
      expect(c.figures).toHaveLength(n)
      for (const f of c.figures) {
        for (const v of [f.cx, f.cy, f.w, f.h]) expect(Number.isFinite(v), at).toBe(true)
        expect(f.w / f.h).toBeCloseTo((f.box.w * info(f.imageId).width) / (f.box.h * info(f.imageId).height), 5)
        const x = Math.min(W, f.cx + f.w / 2) - Math.max(0, f.cx - f.w / 2), y = Math.min(H, c.clipY, f.cy + f.h / 2) - Math.max(0, f.cy - f.h / 2)
        expect((x * y) / (f.w * f.h), at + f.id).toBeGreaterThan(0.4)
      }
    }
  })

  it('hält alle Gesichter frei', () => {
    const low: string[] = []
    for (const [W, H] of [[210, 297], [500, 700], [700, 500]]) for (const n of [2, 3, 4, 5, 6]) for (const seed of [0, 1, 2, 3, 4, 5]) {
      const d = make({ template, seed }, n, W, H)
      const v = headVisibility(d.collage.figures, freeze(collageScene(d, W, H, info)), W, H, info)
      for (const [id, x] of Object.entries(v)) if (x < 0.55) low.push(`${W}x${H} n=${n} seed=${seed} ${id} ${x.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it('mischt neu, aber wiederholbar', () => {
    const at = (seed: number) => JSON.stringify(freeze(collageScene(make({ template, seed }, 4), 500, 700, info)))
    expect(at(1)).toBe(at(1))
    expect(new Set([0, 1, 2, 3, 4, 5].map(at)).size).toBe(6)
  })

  it('hält die gewählte Hauptfigur vorn und am größten', () => {
    for (const mainId of ['f0', 'f1', 'f2']) {
      const f = collageScene(make({ template, mainId }, 3), 500, 700, info).collage!.figures
      const main = f.find((x) => x.id === mainId)!
      if (template !== 'fragment') expect(f[f.length - 1].id).toBe(mainId)
      if (template !== 'reihe') for (const o of f) expect(main.w * main.h).toBeGreaterThanOrEqual(o.w * o.h * 0.999)
    }
  })

  it('übernimmt eigene Positionen unverändert', () => {
    const doc = make({ template }, 3)
    const all = freeze(collageScene(doc, 500, 700, info))
    const again = collageScene({ ...doc, collage: { ...doc.collage, placements: all } }, 500, 700, info)
    const back = freeze(again)
    for (const id of Object.keys(all)) for (const k of ['x', 'y', 's', 'rot'] as const) expect(back[id][k]).toBeCloseTo(all[id][k], 9)
  })
})
