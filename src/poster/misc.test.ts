import { describe, expect, it } from 'vitest'
import { isAllowed } from '../../proxy'
import { initial, reduce } from '../store'
import { parseLine } from '../ui/Editor'
import { pixels } from '../export/png'
import { effectiveDpi, largestSharp, parseCm, sceneFor, withBleed } from './formats'
import { sort } from '../music'
import type { Hit } from '../music/types'
import { codePath, parseSpotify } from '../music/spotify'
import { labelFrom, matchesSong } from '../music/itunes'
import { templates } from './templates'
import { cover, make } from './testkit'

describe('Kleinteile', () => {
  it('liest eingefügte Songzeilen', () => {
    expect(parseLine('3. Regen  3:07')).toEqual({ title: 'Regen', length: '3:07' })
    expect(parseLine('7000std (feat. Souly) - 2:41')).toEqual({ title: '7000std (feat. Souly)', length: '2:41' })
    expect(parseLine('Regen')).toEqual({ title: 'Regen', length: '' })
  })
  it('liest das Label aus der Copyright-Zeile', () => {
    expect(labelFrom('℗ 2023 Souly')).toBe('Souly')
    expect(labelFrom('℗ 2006 Calderstone Productions Limited (a division of Universal Music Group) / Apple Corps Ltd.')).toBe('Calderstone Productions Limited')
    expect(labelFrom('This Compilation ℗ 2023 Calderstone Productions Limited')).toBe('Calderstone Productions Limited')
    expect(labelFrom('℗ 2018 Young Money Entertainment/Cash Money Records, under exclusive license to UMG')).toBe('Young Money Entertainment/Cash Money Records')
  })
  it('liest Spotify-Links', () => {
    const ref = { type: 'album', id: '5GWhPUtYOpjZo28JNQaFzq' }
    for (const t of ['https://open.spotify.com/album/5GWhPUtYOpjZo28JNQaFzq?si=x', 'https://open.spotify.com/intl-de/album/5GWhPUtYOpjZo28JNQaFzq', ' spotify:album:5GWhPUtYOpjZo28JNQaFzq'])
      expect(parseSpotify(t)).toEqual(ref)
    for (const t of ['', 'https://evil.com/album/5GWhPUtYOpjZo28JNQaFzq', 'https://open.spotify.com/album/kurz']) expect(parseSpotify(t)).toBeNull()
    expect(() => codePath('<svg></svg>')).toThrow()
  })
  it('findet Alben über den Song', () => {
    expect(matchesSong('Souly Nebel', 'Nebel', 'Souly')).toBe(true)
    expect(matchesSong('nebel sou', 'Nebel (feat. X)', 'Souly')).toBe(true)
    expect(matchesSong('Souly', 'Nebel', 'Souly')).toBe(false)
    expect(matchesSong('Souly Nebel', 'Regentage', 'Souly')).toBe(false)
    const h = (title: string, kind: Hit['kind'], song?: string, artist = 'Souly') => ({ title, kind, song, artist, year: '2024' }) as Hit
    const r = sort([h('Sterne', 'Album', undefined, 'X'), h('Sterne nehmen', 'Single', 'Sterne nehmen'), h('Bossbaby Tape', 'Album', 'Sterne nehmen')], 'sterne nehmen')
    expect(r.map((x) => x.title)).toEqual(['Bossbaby Tape', 'Sterne nehmen'])
  })
  it('macht rückgängig und fasst Tippen zusammen', () => {
    const type = (title: string, at: number) => ({ type: 'set' as const, patch: () => ({ title }), key: 'title', at })
    let h = [type('a', 1), type('ab', 2), type('abc', 9000)].reduce(reduce, initial)
    h = reduce(h, { type: 'undo' })
    expect(h.doc.title).toBe('ab')
    expect(reduce(h, { type: 'undo' }).doc.title).toBe('')
    expect(reduce(h, { type: 'redo' }).doc.title).toBe('abc')
  })
  it('Proxy lässt nur Musikdienste zu', () => {
    expect(isAllowed('https://itunes.apple.com/search')).toBe(true)
    for (const u of ['http://itunes.apple.com', 'https://evilarchive.org', 'https://localhost/x', 'https://archive.org.evil.com', 'https://archive.org:8443/']) expect(isAllowed(u)).toBe(false)
  })
})

describe('Formate und Export', () => {
  it('liest Maße in cm', () => {
    expect(parseCm('61')).toBe(610)
    expect(parseCm('91,5')).toBe(915)
    for (const t of ['', '9,9', '131', 'abc', '-20', '5e1']) expect(parseCm(t)).toBeNull()
  })
  it('vergrößert randlose Cover gleichmäßig in den Beschnitt', () => {
    const s = templates.kante.layout(make(12), 500, 700, cover)
    const before = s.items.find((i) => i.kind === 'image')!, after = withBleed(s, 3).items.find((i) => i.kind === 'image')!
    if (before.kind !== 'image' || after.kind !== 'image') throw new Error()
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(-3)
    expect(after.x + after.w).toBeCloseTo(503)
    expect(after.w / after.h).toBeCloseTo(before.w / before.h)
  })
  it('zieht nur Randflächen in den Beschnitt', () => {
    const s = withBleed(templates.klassik.layout(make(5), 500, 700, cover), 3)
    expect(s.items[0]).toMatchObject({ x: -3, y: -3, w: 506, h: 706 })
    expect(s.items.slice(1)).toEqual(templates.klassik.layout(make(5), 500, 700, cover).items.slice(1))
  })
  it('rechnet Pixel für 300 dpi', () => {
    expect([210, 297, 500, 700, 594, 841, 506].map((v) => pixels(v))).toEqual([2480, 3508, 5906, 8268, 7016, 9933, 5976])
  })
  it('nennt die effektive Auflösung', () => {
    const d = make(5, { width: 594, height: 841 })
    const r = effectiveDpi(sceneFor(d, cover), () => cover)!
    expect(r.dpi).toBeCloseTo(3000 / (r.widthMm / 25.4))
    expect(r.dpi).toBeLessThan(200)
    expect(largestSharp(d, cover)).toBe('A2')
  })
})
