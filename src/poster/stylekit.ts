import { describe, expect, it } from 'vitest'
import { plainTitle } from '../store'
import { inkBox } from './fonts'
import { templates } from './templates'
import { cover, make } from './testkit'
import { settled, titled } from './titled'
import type { AlbumDoc, TitleFont, TitleStyle } from './types'

const styles: [TitleFont | null, Partial<TitleStyle>][] = [
  ['schwung', {}], ['feder', { size: 160, slant: 10 }], ['signatur', { artist: true }], ['hand', { spacing: 20 }], ['kursiv', { size: 200, weight: 100 }],
  [null, { size: 50 }], [null, { letters: 'normal', size: 180 }], ['weit', { spacing: 50, slant: 25 }],
]
const formats = [[210, 297], [700, 500], [300, 300]]

/** Je Vorlage eine Datei-Hälfte, damit die Prüfungen parallel laufen. */
export const checkStyles = (keys: AlbumDoc['template'][]) => describe.each(keys)('Schriftstile in %s', (key) => {
  const lay = (d: AlbumDoc, w: number, h: number) => titled({ ...d, template: key }, null, (x) => templates[key].layout(x, w, h, cover))
  it.each(formats)('Titel bleibt im Blatt, berührt keine Songs, alle Songs sind da: %d × %d', (w, h) => {
    const bad: string[] = []
    for (const [font, st] of styles) for (const title of ['Bossbaby Tape', 'traence', 'Ich wünschte, es würd’ mich kümmern (DELUXE)']) for (const n of [5, 17]) {
      const s = lay(make(n, { title, titleFont: font, titleStyle: { ...plainTitle, ...st } }), w, h)
      const songs = s.items.flatMap((i) => (i.kind === 'text' && i.role === 'nr' ? [i.text] : []))
      if (songs.length !== n || !settled(s, 0)) bad.push(`${w}x${h} ${font} ${JSON.stringify(st)} ${title} ${n}`)
    }
    expect(bad).toEqual([])
  }, 30_000)
  it('Unterschrift und Code stehen frei in der untersten Zeile', () => {
    for (const [w, h] of formats) for (const n of [1, 17]) for (const show of [true, false]) {
      const s = lay(make(n, { spotify: { show, url: 'x', title: '', path: 'M0 0Z' } }), w, h), u = Math.min(w, h) / 100
      const t = s.items.find((i) => i.kind === 'text' && i.role === 'unterschrift')
      if (t?.kind !== 'text') throw new Error('fehlt')
      const b = inkBox(t), at = `${w}x${h} n=${n}`
      expect(b.h, at).toBeGreaterThan(2 * u)
      expect(b.x + b.w, at).toBeLessThanOrEqual(w - 6 * u); expect(b.y + b.h, at).toBeLessThan(h - 5 * u)
      expect(s.items.filter((i) => i.kind === 'path' && i.d === 'M0 0Z')).toHaveLength(show ? 1 : 0)
      for (const i of s.items.slice(1)) {
        if (i === t || i.kind === 'layer' || (i.kind === 'image' && i.w >= w)) continue
        const q = i.kind === 'text' ? inkBox(i) : i, e = 0.05
        const hit = b.x + e < q.x + q.w && q.x + e < b.x + b.w && b.y + e < q.y + q.h && q.y + e < b.y + b.h
        expect(hit, at + JSON.stringify(i)).toBe(false)
      }
    }
  })
})
