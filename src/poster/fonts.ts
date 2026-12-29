import * as fontkit from 'fontkit'
import type { Font } from 'fontkit'
import type { FontKey, SceneItem, TextFont, TitleFont, TitleStyle } from './types'

/**
 * Text wird überall (Vorschau und Export) mit denselben Schriftdateien gesetzt.
 * Dadurch stimmt die Vorschau exakt mit dem Druck überein.
 */
type Entry = { main: Font; fallback: Font }
const fonts = {} as Record<FontKey, Entry>
const files = new Map<Font, Uint8Array>()

/** Die Originaldatei einer Schrift, zum Einbetten ins PDF. */
export const fontFile = (f: Font) => files.get(f)!

export function registerFont(key: FontKey, main: Uint8Array, fallback: Uint8Array) {
  fonts[key] = {
    main: fontkit.create(main as never) as Font,
    fallback: fontkit.create(fallback as never) as Font,
  }
  files.set(fonts[key].main, main)
  files.set(fonts[key].fallback, fallback)
}

/** Schreibschriften: nie in Versalien, ohne Laufweitenkorrektur, Schwünge ragen über die Zeichenbreite hinaus. */
const SCRIPT = new Set<FontKey>(['schwung', 'feder', 'signatur', 'hand'])
/** Ausgleich für Schriften, die bei gleicher Größe viel kleiner wirken */
const BOOST: Partial<Record<FontKey, number>> = { schwung: 2.1, feder: 1.6, signatur: 2, hand: 1.25, kursiv: 1.05 }

interface Setting { font: TitleFont | null; style: TitleStyle | null; text: TextFont | null; room: boolean; songs: TitleFont | null }
let now: Setting = { font: null, style: null, text: null, room: false, songs: null }
const isTitle = (k: FontKey) => k === 'head' || k === 'display'
const real = (k: FontKey): FontKey => {
  const r = k === 'head' ? now.font ?? 'bold' : k === 'display' ? now.font ?? 'schmal' : k
  return now.text && (r === 'regular' || r === 'medium' || r === 'bold') && !isTitle(k) ? `${now.text}-${r}` : r
}
export const isScript = (f: TitleFont | null) => !!f && SCRIPT.has(f)
const script = () => !!now.font && SCRIPT.has(now.font)
const slantOf = () => Math.tan(((now.style?.slant ?? 0) * Math.PI) / 180)
const weightOf = () => (now.style?.weight ?? 0) * 0.0005
const track = (k: FontKey, t: number) => (isTitle(k) ? (script() ? 0 : t) + (now.style?.spacing ?? 0) / 100 : t)

/** Weicht der Titel von dem ab, wofür die Vorlagen entworfen sind? */
export const customTitle = (font: TitleFont | null, s: TitleStyle) =>
  (!!font && SCRIPT.has(font)) || s.size !== 100 || !!s.spacing || !!s.slant || !!s.weight || s.letters !== null || s.artist
const custom = () => !!now.style && customTitle(now.font, now.style)

/** Zeile für Unterschrift und Spotify-Code unter allem anderen, in Hundertsteln der kurzen Seite */
export const signRoom = () => (now.room ? 7.6 : 0)

/** Größe, die die Titelschrift gegenüber der Vorlage haben soll */
export const titleScale = () => ((now.style?.size ?? 100) / 100) * (now.font ? BOOST[now.font] ?? 1 : 1)
/** Titel in Versalien, außer Schrift oder Einstellung wollen etwas anderes */
export const titleCaps = (t: string) => {
  const l = now.style?.letters ?? null
  return l === 'gross' || (l === null && !script()) ? t.toLocaleUpperCase('de') : t
}
const upper = () => titleCaps('a') === 'A'
/** Abstand von der Oberkante bis zur ersten Grundlinie, bei Größe 1 */
export const titleTop = (line: string) => (custom() ? inkTop(line, 'head') : capHeight('head'))
/** Platz für Unterlängen unter der letzten Zeile, soweit die Vorlage ihn nicht ohnehin lässt */
export const titleDrop = (line: string, given = 0.2) => (custom() || (!upper() && !given) ? Math.max(0, inkLow(line, 'head') - given) : 0)
/** Zusatz zum engen Zeilenabstand der Versalien, sobald es Unterlängen gibt */
export const titleLead = () => (upper() ? 0 : 0.16)
export const titleAlign = () => now.style?.align ?? 'links'
/** Eigene Schrift der Songliste und ihr Größenausgleich */
export const songFont = () => now.songs
export const songScale = () => (now.songs ? BOOST[now.songs] ?? 1 : 1)
/** Schrift des Künstlernamens */
export const artistFont = (k: FontKey): FontKey => (now.style?.artist ? 'head' : k)
export const artistScale = () => (now.style?.artist ? (now.font ? BOOST[now.font] ?? 1 : 1) : 1)
export const artistCaps = (t: string) => (now.style?.artist && script() ? t : t.toLocaleUpperCase('de'))

/** Setzt eine Szene mit der gewählten Titel- und Textschrift. */
export function withTitleFont<T extends { items: SceneItem[] }>(font: TitleFont | null, layout: () => T, style: TitleStyle | null = null, text: TextFont | null = null, room = false, songs: TitleFont | null = null): T {
  const before = now
  now = { font, style, text, room, songs }
  try {
    const s = layout()
    for (const i of s.items) {
      if (i.kind !== 'text') continue
      if (isTitle(i.font)) {
        const [l] = overhang(i.text, i.font)
        const w = measure(i.text, i.font, i.size, i.tracking)
        i.tracking = track(i.font, i.tracking)
        if (l) { if (i.up) i.y -= l * i.size; else i.x += l * i.size }
        i.w = w - l * i.size
        if (slantOf()) i.slant = slantOf()
        if (weightOf()) i.weight = weightOf()
      }
      i.font = real(i.font)
    }
    return s
  } finally { now = before }
}

export interface PlacedGlyph { font: Font; id: number; cps: number[]; x: number; path: () => Cmd[] }
export interface Cmd { command: string; args: number[] }
interface Shaped { width: number; count: number; glyphs: PlacedGlyph[] }

const cache = new Map<string, Shaped>()

/** Setzt Text in Größe 1; Breiten skalieren linear mit der Schriftgröße. */
export function shape(text: string, k: FontKey, tnum = false): Shaped {
  const key = real(k)
  const ck = `${key}|${tnum ? 1 : 0}|${text}`
  const hit = cache.get(ck)
  if (hit) return hit
  const { main, fallback } = fonts[key]
  // Gleich breit nur die Ziffern: der Doppelpunkt würde sonst zu weit laufen.
  const runs: { font: Font; text: string; tab: boolean }[] = []
  for (const ch of text) {
    const cp = ch.codePointAt(0)!
    const font = main.hasGlyphForCodePoint(cp) || !fallback.hasGlyphForCodePoint(cp) ? main : fallback
    const last = runs[runs.length - 1]
    const tab = tnum && ch >= '0' && ch <= '9'
    if (last && last.font === font && last.tab === tab) last.text += ch
    else runs.push({ font, text: ch, tab })
  }
  const glyphs: PlacedGlyph[] = []
  let x = 0
  for (const r of runs) {
    const em = r.font.unitsPerEm
    const run = r.font.layout(r.text, { tnum: r.tab } as never)
    run.glyphs.forEach((g, i) => {
      const p = run.positions[i]
      glyphs.push({ font: r.font, id: g.id, cps: g.codePoints, x: x + p.xOffset / em, path: () => (g.path as unknown as { commands: Cmd[] }).commands })
      x += p.xAdvance / em
    })
  }
  const out = { width: x, count: glyphs.length, glyphs }
  if (cache.size > 40000) cache.clear()
  cache.set(ck, out)
  return out
}

export function measure(text: string, key: FontKey, size: number, tracking = 0, tnum = false) {
  const s = shape(text, key, tnum)
  const w = s.width + Math.max(0, s.count - 1) * track(key, tracking)
  if (!isTitle(key)) return w * size
  const [l, r] = overhang(text, key)
  return (w + l + r + slantOf() * capHeight(key) + weightOf()) * size
}

/** Wie weit Schwünge links und rechts über die Zeichenbreite hinausragen, bei Größe 1 */
function overhang(text: string, key: FontKey): [number, number] {
  if (!script()) return [0, 0]
  const s = shape(text, key), b = extent(s)
  return [Math.max(0, -b.l), Math.max(0, b.r - s.width)]
}
interface Extent { l: number; r: number; t: number; b: number }
const extents = new WeakMap<Shaped, Extent>()
function extent(s: Shaped, tracking = 0): Extent {
  if (!tracking) { const hit = extents.get(s); if (hit) return hit }
  let l = Infinity, r = -Infinity, t = -Infinity, b = Infinity
  s.glyphs.forEach((g, i) => {
    const q = g.font.getGlyph(g.id).bbox, em = g.font.unitsPerEm, x = g.x + i * tracking
    if (!(q.maxX > q.minX)) return
    l = Math.min(l, x + q.minX / em); r = Math.max(r, x + q.maxX / em); t = Math.max(t, q.maxY / em); b = Math.min(b, q.minY / em)
  })
  const e = l === Infinity ? { l: 0, r: 0, t: 0, b: 0 } : { l, r, t, b }
  if (!tracking) extents.set(s, e)
  return e
}
/** Unterlänge einer Zeile bei Größe 1 */
export const inkLow = (text: string, key: FontKey) => Math.max(0, -extent(shape(text, key)).b)

/** Fläche, die eine fertig gesetzte Zeile wirklich bedeckt, in Millimetern */
export function inkBox(i: Extract<SceneItem, { kind: 'text' }>) {
  const e = extent(shape(i.text, i.font, i.tnum), i.tracking), k = i.size, p = (i.weight ?? 0) / 2, sl = i.slant ?? 0
  const l = (e.l + Math.min(0, sl * e.b) - p) * k, r = (e.r + Math.max(0, sl * e.t) + p) * k, t = (e.t + p) * k, b = (e.b - p) * k
  return i.up ? { x: i.x - t, y: i.y - r, w: t - b, h: r - l } : { x: i.x + l, y: i.y - t, w: r - l, h: t - b }
}

/** Höhe der Versalien, am H gemessen: manche Schriftdateien geben hier falsche Werte an. */
const caps = new Map<FontKey, number>()
export const capHeight = (key: FontKey) => {
  const k = real(key)
  let h = caps.get(k)
  if (h === undefined) { const f = fonts[k].main; caps.set(k, (h = f.glyphForCodePoint(72).bbox.maxY / f.unitsPerEm)) }
  return h
}

/** Höchster Punkt einer Zeile bei Größe 1, also mit Umlautpunkten und Akzenten. */
export const inkTop = (text: string, key: FontKey) =>
  Math.max(capHeight(key), extent(shape(text, key)).t)

/** Zeichen, die in keiner eingebetteten Schrift vorkommen. */
export function missingChars(text: string): string[] {
  const { main, fallback } = fonts.regular
  const miss = [...text].filter((c) => {
    const cp = c.codePointAt(0)!
    return cp > 32 && !main.hasGlyphForCodePoint(cp) && !fallback.hasGlyphForCodePoint(cp)
  })
  return [...new Set(miss)]
}

const n = (v: number) => Math.round(v * 1000) / 1000

export function textToPath(t: { text: string; font: FontKey; size: number; x: number; y: number; tracking: number; tnum: boolean; up?: boolean; slant?: number }) {
  let d = ''
  shape(t.text, t.font, t.tnum).glyphs.forEach((g, i) => {
    const k = t.size / g.font.unitsPerEm
    const ox = t.x + (g.x + i * t.tracking) * t.size
    for (const c of g.path()) {
      const letter = { moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' }[c.command]
      d += letter
      for (let a = 0; a < c.args.length; a += 2) {
        const px = ox + (c.args[a] + (t.slant ?? 0) * c.args[a + 1]) * k, py = t.y - c.args[a + 1] * k
        d += t.up ? `${n(t.x + (py - t.y))} ${n(t.y - (px - t.x))} ` : `${n(px)} ${n(py)} `
      }
    }
  })
  return d
}
