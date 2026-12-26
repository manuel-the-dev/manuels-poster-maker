import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { emptyDoc } from '../store'
import { capHeight, registerFont, withTitleFont } from './fonts'
import { TITLE_FONTS, templates } from './templates'
import type { AlbumDoc, ImageAsset, TitleFont } from './types'

const TITLES: Record<TitleFont, string> = {
  schmal: 'archivo-narrow/700Bold/ArchivoNarrow_700Bold', hoch: 'anton/400Regular/Anton_400Regular', breit: 'archivo-black/400Regular/ArchivoBlack_400Regular',
  weit: 'unbounded/800ExtraBold/Unbounded_800ExtraBold', gotik: 'grenze-gotisch/800ExtraBold/GrenzeGotisch_800ExtraBold', serif: 'instrument-serif/400Regular/InstrumentSerif_400Regular', pixel: 'pixelify-sans/700Bold/PixelifySans_700Bold',
  schwung: 'monsieur-la-doulaise/400Regular/MonsieurLaDoulaise_400Regular', feder: 'pinyon-script/400Regular/PinyonScript_400Regular',
  signatur: 'mrs-saint-delafield/400Regular/MrsSaintDelafield_400Regular', kursiv: 'playfair-display/700Bold_Italic/PlayfairDisplay_700Bold_Italic', hand: 'dancing-script/700Bold/DancingScript_700Bold',
}
const TEXTS = { eng: 'archivo-narrow/*/ArchivoNarrow_*', buch: 'source-serif-4/*/SourceSerif4_*', mono: 'ibm-plex-mono/*/IBMPlexMono_*' } as const

beforeAll(() => {
  const f = (p: string) => new Uint8Array(readFileSync(`node_modules/@expo-google-fonts/${p}.ttf`))
  registerFont('regular', f('schibsted-grotesk/400Regular/SchibstedGrotesk_400Regular'), f('onest/400Regular/Onest_400Regular'))
  registerFont('medium', f('schibsted-grotesk/500Medium/SchibstedGrotesk_500Medium'), f('onest/500Medium/Onest_500Medium'))
  for (const [k, p] of Object.entries(TITLES)) registerFont(k as TitleFont, f(p), f('onest/700Bold/Onest_700Bold'))
  for (const [k, p] of Object.entries(TEXTS)) for (const [w, n] of [['regular', '400Regular'], ['medium', '500Medium'], ['bold', '700Bold']] as const)
    registerFont(`${k as keyof typeof TEXTS}-${w}`, f(p.replaceAll('*', n)), f(`onest/${n}/Onest_${n}`))
  registerFont('bold', f('schibsted-grotesk/700Bold/SchibstedGrotesk_700Bold'), f('onest/700Bold/Onest_700Bold'))
})

export const cover = { id: 'c', width: 3000, height: 3000, lightEdge: false, edge: null } as ImageAsset
const names = ['Bossbaby', 'Ich wünschte, es würd’ mich kümmern (feat. Loco Candy & Bovskey)', 'Regen', 'Sterne nehmen', 'Donaudampfschifffahrtsgesellschaftskapitänsmütze']
export const make = (n: number, p: Partial<AlbumDoc> = {}): AlbumDoc => ({
  ...emptyDoc, title: 'Bossbaby Tape', artist: 'Souly', year: '2024', release: '23. Februar 2024', label: 'Souly Records GmbH & Co. KG', palette: ['#000', '#444', '#888', '#ccc', '#eee'],
  tracks: Array.from({ length: n }, (_, i) => ({ id: String(i), title: names[i % names.length], length: i % 7 ? '3:07' : '1:12:44' })), ...p,
})
const formats = [[210, 297], [297, 420], [420, 594], [594, 841], [300, 400], [500, 700], [610, 915], [400, 400], [100, 1300], [130, 180], [900, 1300]]

/** Prüft eine Vorlage in allen Formaten und Songzahlen. Je Vorlage eine Datei, damit sie parallel laufen. */
export const checkTemplate = (key: AlbumDoc['template']) => describe(`Vorlage ${key}`, () => {
  const layout = (d: AlbumDoc, w: number, h: number, c: ImageAsset) => withTitleFont(TITLE_FONTS[key] ?? null, () => templates[key].layout(d, w, h, c))
  const docs: [string, AlbumDoc][] = [
    ...[0, 1, 5, 8, 12, 17, 23, 30, 45].map((n) => [`${n} Songs`, make(n)] as [string, AlbumDoc]),
    ['Spotify-Code', make(17, { customText: 'Für Lena', spotify: { show: true, url: 'x', title: '', path: 'M0 0Z' } })],
    ['Code ohne Eckdaten', make(30, { release: '', year: '', label: '', totalText: '', spotify: { show: true, url: 'x', title: '', path: 'M0 0Z' } })],
    ['langer Titel', make(30, { title: 'Ich wünschte, es würd’ mich kümmern und zwar für immer (DELUXE)', artist: 'Souly, overshiaat, Bovskey & Loco Candy', customText: 'Für Lena.\n'.repeat(12) })],
  ]
  for (const [w0, h0] of formats) for (const [w, h] of [[w0, h0], [h0, w0]]) for (const [name, d] of docs)
    it(`${w}×${h}, ${name}: nichts läuft über, überlappt oder fehlt`, () => {
      const s = layout(d, w, h, cover)
      const m = 0.065 * Math.min(w, h) - 0.01
      const boxes = s.items.slice(1).filter((i) => !('deco' in i && i.deco) && !(i.kind === 'text' && i.role === 'punkte')).map((i) => i.kind === 'text' && i.up ? { x: i.x - i.size * capHeight(i.font), y: i.y - i.w, w: i.size * capHeight(i.font), h: i.w, i } : i.kind === 'text'
        ? { x: i.x, y: i.y - i.size * 0.72, w: i.w, h: i.size * 0.72, i } : { x: i.x, y: i.y, w: i.w, h: i.h, i })
      for (const b of boxes) {
        expect(b.w).toBeGreaterThan(0)
        // Randlose Cover dürfen bis an die Papierkante, aber nicht darüber.
        if (b.i.kind === 'image' && name && b.y === 0) { expect(b.x).toBeGreaterThan(m); expect(b.x + b.w).toBeCloseTo(w); expect(b.h).toBeLessThanOrEqual(h + 0.01); continue }
        expect(b.x).toBeGreaterThanOrEqual(m)
        expect(b.y).toBeGreaterThanOrEqual(m - 0.02 * w)
        expect(b.x + b.w).toBeLessThanOrEqual(w - m)
        expect(b.y + b.h).toBeLessThanOrEqual(h - m + 0.02)
      }
      for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
        const p = boxes[a], q = boxes[b], e = 0.02
        const hit = p.x + e < q.x + q.w && q.x + e < p.x + p.w && p.y + e < q.y + q.h && q.y + e < p.y + p.h
        expect(hit, JSON.stringify([p.i, q.i])).toBe(false)
      }
      const got = s.items.flatMap((i) => (i.kind === 'text' && i.role === 'song' ? [i.text] : [])).join('').replace(/\s/g, '')
      expect(got.toUpperCase()).toBe(d.tracks.map((t) => t.title).join('').replace(/\s/g, '').toUpperCase())
      // Lesbar: auf A4 mindestens 6 pt bei bis zu 30 Songs.
      const song = s.items.find((i) => i.kind === 'text' && i.role === 'song')
      if (song?.kind === 'text' && d.tracks.length <= 30 && w !== h) expect(song.size / Math.min(w, h) * 210 / 25.4 * 72).toBeGreaterThan(6)
    })
})

