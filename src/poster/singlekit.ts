import { describe, expect, it } from 'vitest'
import { plainTitle } from '../store'
import { inkBox } from './fonts'
import { TITLE_FONTS, templates } from './templates'
import { cover, make } from './testkit'
import { settled, titled } from './titled'
import type { AlbumDoc, ImageAsset, TitleFont } from './types'

const formats = [[210, 297], [297, 210], [500, 700], [700, 500], [610, 915], [300, 300], [130, 180], [100, 700], [700, 100]]
const images = [cover, { ...cover, width: 3000, height: 1700 }, { ...cover, width: 1700, height: 3000 }, null] as (ImageAsset | null)[]
const titles = ['X', 'Gar nix', 'Ich wünschte, es würd’ mich kümmern', 'Donaudampfschifffahrt (feat. Loco Candy & Bovskey)', '']
const code = { show: true, url: 'x', title: '', path: 'M0 0Z' }

/** Prüft Single-Vorlagen mit einem und mehreren Songs, vielen Formaten, Bildern und Schriften. */
export const checkSingle = (keys: AlbumDoc['template'][]) => describe.each(keys)('Single-Vorlage %s', (key) => {
  const lay = (d: AlbumDoc, w: number, h: number, c: ImageAsset | null) => titled({ ...d, template: key }, TITLE_FONTS[key] ?? null, (x) => templates[key].layout(x, w, h, c))
  it.each(formats)('nichts läuft über, überlappt oder fehlt: %d × %d', (w, h) => {
    const bad = new Set<string>(), u = Math.min(w, h) / 100
    for (const img of images) for (const title of titles) for (const n of [1, 3, 12]) for (const v of [0, 1, 2, 3]) {
      const own = v === 1 ? 'Eine Zeile nur für dich\nund noch eine' : '', font: TitleFont | null = v === 2 ? 'schwung' : v === 3 ? 'weit' : null
      const d = make(n, { title, artist: v === 3 ? 'Pashanim' : 'Souly', customText: own, titleFont: font, titleStyle: { ...plainTitle, ...(v === 3 ? { size: 170, artist: true } : {}) }, songFont: v === 3 ? 'pixel' : null, ...(v ? { spotify: code } : {}) })
      if (n === 1) d.tracks[0].title = title || 'Regen'
      const s = lay(d, w, h, img), at = `${title}|n${n}|v${v}|${img ? img.width / img.height : 'ohne'}`
      if (!settled(s, 0)) bad.add(`Titel ${at}`)
      if (s.items.some((i) => i.kind !== 'layer' && !(i.w > 0) || (i.kind === 'text' && !(i.size > 0)))) bad.add(`leer ${at}`)
      const songs = s.items.filter((i) => i.kind === 'text' && i.role === 'nr').length
      if (songs !== (n === 1 ? 0 : n)) bad.add(`Songs ${songs} ${at}`)
      if (!s.items.some((i) => i.kind === 'text' && i.role === 'titel') && (title || n === 1)) bad.add(`kein Titel ${at}`)
      if (own && !s.items.some((i) => i.kind === 'text' && (i.role === 'eigen' || key === 'zeilen'))) bad.add(`eigen ${at}`)
      const boxes = s.items.slice(1).filter((i) => !('deco' in i && i.deco)).map((i) => ({ i, b: i.kind === 'text' ? inkBox(i) : i }))
      for (const { i, b } of boxes) if (b.x < 2.4 * u || b.y < 2.4 * u || b.x + b.w > w - 2.4 * u || b.y + b.h > h - 2.4 * u) bad.add(`Rand ${i.kind === 'text' ? i.role : i.kind} ${at}`)
      for (let a = 0; a < boxes.length; a++) for (let c = a + 1; c < boxes.length; c++) {
        const p = boxes[a].b, q = boxes[c].b, e = 0.25 * u, name = (x: (typeof boxes)[0]) => (x.i.kind === 'text' ? x.i.role : x.i.kind)
        if (name(boxes[a]) === name(boxes[c]) && name(boxes[a]) !== 'image') continue
        if (p.x + e < q.x + q.w && q.x + e < p.x + p.w && p.y + e < q.y + q.h && q.y + e < p.y + p.h) bad.add(`${name(boxes[a])}/${name(boxes[c])} ${at}`)
      }
    }
    expect([...bad].slice(0, 12), `${bad.size} Fehler`).toEqual([])
  }, 60_000)
})
