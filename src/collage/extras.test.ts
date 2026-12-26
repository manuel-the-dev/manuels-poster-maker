import { describe, expect, it } from 'vitest'
import { combine, faceBox, islands, spread } from './matte'
import { extraBox, extraItem, mapPath, SHAPES } from './extras'
import { info, make } from './kit'
import { collageScene } from './templates'
import type { Extra } from './types'

const e = (p: Partial<Extra>): Extra => ({ id: 'a', kind: 'text', text: 'Hallo\nWelt', font: 'hand', color: '#ff0000', x: 0.5, y: 0.4, s: 0.5, rot: 0, behind: false, ...p })

describe('Freie Texte und Formen', () => {
  it('jede Form sitzt an ihrem Platz, auch gedreht, und kennt nur Befehle, die das PDF schreiben kann', () => {
    for (const kind of ['text', ...Object.keys(SHAPES)] as Extra['kind'][]) for (const rot of [0, 33, -120]) {
      const x = e({ kind, rot }), i = extraItem(x, 500, 700)!, b = extraBox(x, 500, 700)
      expect(i.d).toMatch(/^[MLCZ\d.\s-]+$/)
      expect(b.w).toBeCloseTo(250, 3)
      const r = Math.hypot(b.w, b.h) / 2 + 0.01
      expect(i.x).toBeGreaterThanOrEqual(250 - r); expect(i.x + i.w).toBeLessThanOrEqual(250 + r)
      expect(i.y).toBeGreaterThanOrEqual(280 - r); expect(i.y + i.h).toBeLessThanOrEqual(280 + r)
      const v = i.d.match(/-?[\d.]+/g)!.map(Number)
      expect(Math.max(...v.filter((_, k) => !(k % 2)))).toBeCloseTo(360, 0)
    }
    // Ungedreht füllt jede Form ihren Rahmen; sonst wäre sie auf dem Poster nur ein Punkt.
    for (const [kind, { d }] of Object.entries(SHAPES)) {
      const i = extraItem(e({ kind: kind as Extra['kind'] }), 500, 700)!
      expect(d, kind).not.toMatch(/e/)
      expect(i.w, kind).toBeGreaterThan(210); expect(i.w, kind).toBeLessThan(251)
    }
    expect(extraItem(e({ text: '  ' }), 500, 700)).toBeNull()
  })
  it('liegt vor oder hinter den Personen und verschiebt nichts anderes', () => {
    const plain = collageScene(make({}, 3), 500, 700, info), s = collageScene(make({ extras: [e({ id: 'v' }), e({ id: 'h', kind: 'stern', behind: true })] }, 3), 500, 700, info)
    const at = s.items.findIndex((i) => i.kind === 'layer' && i.layer === 'figuren'), paths = s.items.flatMap((i, k) => (i.kind === 'path' && i.fill === '#ff0000' ? [k] : []))
    expect(paths).toHaveLength(2)
    expect(paths[0]).toBeLessThan(at); expect(paths[1]).toBeGreaterThan(at)
    expect(s.items.filter((i) => i.kind !== 'path' || i.fill !== '#ff0000')).toEqual(plain.items)
    expect(s.collage!.figures).toEqual(plain.collage!.figures)
  })
  it('macht aus quadratischen Kurven gleichwertige kubische', () => {
    expect(mapPath('M0 0 Q3 3 6 0 Z', (x, y) => [x, y])).toBe('M0 0C2 2 4 2 6 0Z')
  })
})

describe('Maske', () => {
  const n = 64, field = (f: (x: number, y: number) => boolean) => Float32Array.from({ length: n * n }, (_, i) => (f(i % n, (i / n) | 0) ? 1 : 0))
  const none = field(() => false), body = (x: number, y: number) => x > 20 && x < 44 && y > 10
  it('behält die Person, füllt Löcher und lässt lose Hände weg', () => {
    const hand = (x: number, y: number) => x < 6 && y > 50, dot = (x: number, y: number) => x === 30 && y === 30
    const a = combine(field((x, y) => (body(x, y) && !dot(x, y)) || hand(x, y)), [field((x, y) => !body(x, y)), none, none, none, field(body), none], n, n)!
    expect(a[40 * n + 30]).toBe(1); expect(a[30 * n + 30]).toBe(1); expect(a[60 * n + 2]).toBe(0); expect(a[5 * n + 30]).toBe(0)
  })
  it('holt Haut zurück, die das Kantenmodell übersieht', () => {
    const arm = (x: number, y: number) => x > 4 && x <= 20 && y > 30 && y < 34
    const a = combine(field(body), [field((x, y) => !body(x, y) && !arm(x, y)), none, field(arm), none, field(body), none], n, n)!
    expect(a[32 * n + 10]).toBeGreaterThan(0.9)
  })
  it('meldet leere Bilder und findet Rahmen und Gesicht', () => {
    expect(combine(none, [field(() => true), none, none, none, none, none], n, n)).toBeNull()
    expect(spread(none, n)).toBeNull()
    expect(spread(field(body), n)).toEqual({ x: 21 / 64, y: 11 / 64, w: 23 / 64, h: 53 / 64 })
    expect(faceBox(field((x, y) => x > 25 && x < 35 && y > 12 && y < 24), n)).toEqual({ x: 26 / 64, y: 13 / 64, w: 9 / 64, h: 11 / 64 })
    expect(islands(field((x, y) => (x + y) % 2 === 0 && x < 2 && y < 2), n, 0.5)).toHaveLength(2)
  })
})
