import type { Look } from '../../collage/types'
import { artistFont, artistScale, inkLow, inkTop, measure, titleDrop, titleLead, titleTop } from '../fonts'
import { layoutSongs } from '../songs'
import { coverSize, fitText, fitTitle, largestTitle, type Style } from '../text'
import type { AlbumDoc, FontKey, ImageAsset, Scene } from '../types'
import { b2, big, BIG, drawBig, foot, setup, type Setup } from './neu'

/** Vorlagen für einzelne Songs: Bild und Titel tragen das Blatt, eine Songliste gibt es nur bei mehreren Songs. */

const plain = (t: string) => t.toLocaleLowerCase('de').replace(/\s*[([].*$/, '').trim()

function single(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Setup {
  const songs = doc.tracks.filter((t) => t.title.trim()), name = doc.title.trim() || (songs.length === 1 ? songs[0].title.trim() : '')
  const s = setup({ ...doc, title: name }, W, H, img)
  // Ein einziger Song, der wie das Poster heißt, steht schon im Titel.
  if (songs.length === 1 && plain(songs[0].title) === plain(name)) { s.songs = []; if (doc.countText === null) s.facts = s.facts.filter((f) => f !== '1 Song') }
  return s
}

type Crop = { x: number; y: number; w: number; h: number }
/** Mittiger Ausschnitt mit dem Seitenverhältnis r = Breite : Höhe; zoom < 1 geht näher heran */
function cut(img: ImageAsset, r: number, zoom = 1, cx = 0.5, cy = 0.5): Crop {
  const ir = img.width / img.height, w = (ir > r ? r / ir : 1) * zoom, h = (ir > r ? 1 : ir / r) * zoom
  const at = (c: number, l: number) => Math.min(Math.max(0, c - l / 2), Math.max(0, 1 - l))
  return { x: at(cx, w), y: at(cy, h), w, h }
}
function picture(s: Setup, img: ImageAsset | null, x: number, y: number, w: number, h: number, crop?: Crop, fx?: Partial<Look>, deco = false) {
  s.b.items.push(img ? { kind: 'image', x, y, w, h, assetId: img.id, ...(crop ? { crop } : {}), ...(fx ? { fx } : {}), ...(deco ? { deco } : {}) } : { kind: 'rect', x, y, w, h, fill: s.c.blank, ...(deco ? { deco } : {}) })
}

interface Words { center?: boolean; title?: boolean; max?: number; lines?: number }
/** Künstlername; gibt die neue Unterkante zurück */
function artist(s: Setup, x: number, w: number, y: number, draw: boolean, center = false) {
  if (!s.artist) return y
  const nf = artistFont('medium'), a = fitText(s.artist, { font: nf }, { max: 3 * s.u * artistScale(), width: w, lines: 2, lead: 1.15 })
  a.lines.forEach((l, i) => { y += (i ? 1.15 : nf === 'head' ? titleTop(l) : 0.74) * a.size; if (draw) s.b.text('künstler', l, center ? x + (w - measure(l, nf, a.size)) / 2 : x, y, a.size, nf, s.c.ink) })
  return y + (nf === 'head' ? titleDrop(a.lines[a.lines.length - 1], 0) : 0.2) * a.size
}
/** Abstand unter dem Titel; Klammern und Kommas reichen bei großer Schrift weit nach unten. */
const under = (s: Setup, t: ReturnType<typeof big>) => Math.max(2.4 * s.u, t.lines.length ? (inkLow(t.lines[t.lines.length - 1], 'display') - titleDrop(t.lines[t.lines.length - 1], 0)) * t.size + 1.2 * s.u : 0)
const listOf = (s: Setup, x: number, w: number, y: number, h: number) =>
  layoutSongs(s.songs, { x, y, w, h }, { max: 2 * s.u, gutter: 4 * s.u, maxCols: s.wide ? 2 : 3, ink: s.c.ink, muted: s.c.muted })

/** Titel, Künstler, Songs und Angaben zwischen y und bottom. Rückgabe: Güte für coverSize. */
function words(s: Setup, x: number, w: number, y: number, bottom: number, draw: boolean, o: Words = {}): number {
  const { u } = s, f = foot(s, x, w, bottom, draw, { center: o.center })
  const need = s.songs.length ? Math.min(26 * u, s.songs.length * 3 * u) + 3 * u : 0
  if (o.title !== false && s.caps) {
    const rest = f - 3 * u - y - (artist(s, x, w, 0, false) + 2.4 * u) - need
    const t = big(s.caps, w, Math.max(7 * u, Math.min(rest, (o.max ?? 30) * u)), o.lines ?? 3, (o.max ?? 30) * u)
    if (draw) drawBig(s, t, x, y, s.c.ink, o.center ? w : undefined)
    y += t.height + under(s, t)
  }
  y = artist(s, x, w, y, draw, o.center)
  if (!s.songs.length) return y <= f - 2 * u ? 1e9 : 1 / (1 + 2 * u + y - f)
  const l = listOf(s, x, w, y + 3 * u, f - 6 * u - y)
  if (draw) s.b.items.push(...l.items)
  return l.size
}

/** Bildfläche oben (quer: links), Text darunter (quer: rechts). height nennt die Höhe der Bildfläche zu ihrer Breite. */
function frame(s: Setup, W: number, H: number, o: Words & { height: (v: number) => number; art: (x: number, y: number, v: number) => void; full?: number; top?: number; gap?: number }): Scene {
  const { u, m } = s, gap = (o.gap ?? 5) * u, top = m + (o.top ?? 0) * u
  let full = (s.wide ? s.inner * 0.52 : s.inner) * (o.full ?? 1)
  const room = s.wide ? s.bottom - m : (s.bottom - m) * 0.86
  for (let i = 0; i < 60 && o.height(full) > room; i++) full *= 0.96
  const at = (v: number) => (s.wide ? { x: m + v + gap + u, y: m, w: s.inner - v - gap - u } : { x: m, y: top + o.height(v) + gap, w: s.inner })
  const v = coverSize(full, full * 0.3, 1.6 * u, (q) => { const p = at(q); return words(s, p.x, p.w, p.y, s.bottom, false, o) })
  o.art(s.wide ? m : (W - v) / 2, s.wide ? (m + s.bottom - o.height(v)) / 2 : top, v)
  const p = at(v)
  words(s, p.x, p.w, p.y, s.bottom, true, o)
  return { width: W, height: H, items: s.b.items }
}

/** „Vollbild“: Das Cover füllt das ganze Blatt und läuft unten aus, der Titel steht groß darauf. */
export function vollbild(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), { u, m } = s, w = s.wide ? s.inner * 0.72 : s.inner
  const f = foot(s, m, w, s.bottom, false)
  const nh = artist(s, m, w, 0, false), lh = s.songs.length ? listOf(s, m, w, 0, (s.songs.length > 12 ? 0.55 : 0.34) * H).bottom + 3 * u : 0
  const t = big(s.caps, w, Math.min(H * 0.27, f - m - nh - lh - 6 * u), 3, 38 * u)
  const top = f - 3.4 * u - lh - nh - under(s, t) - t.height
  picture(s, img, 0, 0, W, H, img ? cut(img, W / H) : undefined, undefined, true)
  drawBig(s, t, m, top, s.c.ink)
  const y = artist(s, m, w, top + t.height + under(s, t), true)
  if (s.songs.length) s.b.items.push(...listOf(s, m, w, y + 3 * u, f - 3.4 * u - y - 3 * u + 0.01).items)
  foot(s, m, w, s.bottom, true)
  return { width: W, height: H, items: s.b.items, ...(img ? { shade: { from: Math.max(0, top - 42 * u), to: Math.max(u, top + t.height * 0.55) } } : {}) }
}

/** Kreis um (180, 180) mit Halbmesser r; back dreht den Umlauf, das ergibt ein Loch */
const circle = (r: number, back = false) => {
  const k = r * 0.5523, c = 180, p = (x: number, y: number) => `${(c + x).toFixed(3)} ${(c + y).toFixed(3)}`, q = back ? -1 : 1
  return `M${p(0, -r)} C${p(q * k, -r)} ${p(q * r, -k)} ${p(q * r, 0)} C${p(q * r, k)} ${p(q * k, r)} ${p(0, r)} C${p(-q * k, r)} ${p(-q * r, k)} ${p(-q * r, 0)} C${p(-q * r, -k)} ${p(-q * k, -r)} ${p(0, -r)} Z`
}
const DISC = 180 * 0.64
const RINGS = Array.from({ length: 13 }, (_, i) => { const r = DISC + 5 + i * 4.4; return circle(r) + ' ' + circle(r - (i % 4 === 3 ? 1.1 : 0.45), true) }).join(' ')

/** „Platte“: das Cover als Bild auf einer Schallplatte, der Grund in einer Farbe des Covers. */
export function platte(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img)
  return frame(s, W, H, {
    height: (v) => v, center: true, gap: 6,
    art: (x, y, v) => {
      const d = v * 0.645, path = (p: string, fill: string, k = 1) => s.b.items.push({ kind: 'path', x: x + (v * (1 - k)) / 2, y: y + (v * (1 - k)) / 2, w: v * k, h: v * k, d: p, fill, deco: true })
      picture(s, img, x + (v - d) / 2, y + (v - d) / 2, d, d, img ? cut(img, 1) : undefined, undefined, true)
      path(circle(180) + ' ' + circle(DISC, true), '#101010')
      path(RINGS, '#343434')
      path(circle(180), '#101010', 0.052)
      path(circle(180), s.c.paper, 0.026)
    },
  })
}

/** „Sofortbild“: weiße Karte, der Titel von Hand auf den Rand geschrieben. */
export function sofort(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), foto = 0.9
  return frame(s, W, H, {
    height: (v) => v * (0.05 + foto * s.rh / s.rw + 0.23), title: false, center: true, full: 0.94,
    art: (x, y, v) => {
      const h = v * foto * s.rh / s.rw, y0 = y + v * (0.05 + s.rh / s.rw * foto)
      s.b.items.push({ kind: 'rect', x: x + 0.5 * s.u, y: y + 0.8 * s.u, w: v, h: v * 0.28 + h, fill: b2('#000000', s.c.paper), deco: true })
      s.b.items.push({ kind: 'rect', x, y, w: v, h: v * 0.28 + h, fill: '#faf8f2', deco: true })
      picture(s, img, x + v * 0.05, y + v * 0.05, v * foto, h)
      const t = big(s.caps, v * 0.84, v * 0.17, 2, v * 0.17)
      drawBig(s, t, x + v * 0.08, y0 + (v * 0.23 - t.height) / 2, '#151515', v * 0.84)
    },
  })
}

/** „Zeilen“: eigener Text ganz groß, etwa die Lieblingszeile; das Cover klein dazu. Ohne eigenen Text steht dort der Titel. */
export function zeilen(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), { u, m, c, b } = s, own = s.own, HEAD: Style = { font: 'head', tracking: -0.02 }
  s.own = ''
  const v = s.wide ? Math.min(s.bottom - m, s.inner * 0.4) : Math.min(30 * u, (s.bottom - m) * 0.3)
  picture(s, img, m, s.wide ? (m + s.bottom - v * s.rh) / 2 : m, v * s.rw, v * s.rh)
  const x = s.wide ? m + v * s.rw + 6 * u : m, w = W - m - x
  // Neben (quer: über) dem großen Text: Songtitel und Künstler
  const tx = s.wide ? x : m + v * s.rw + 4 * u, tw = W - m - tx
  let y = m
  if (own && s.title) {
    const t = fitText(s.title, { font: 'bold' }, { max: 3.4 * u, width: tw, height: v * 0.7, lines: 4, lead: 1.15 })
    t.lines.forEach((l, i) => { y += (i ? 1.15 : 0.74) * t.size; b.text('name', l, tx, y, t.size, 'bold', c.ink) })
    y += 1.9 * u
  }
  y = artist(s, tx, tw, y, true)
  y = (s.wide ? y : Math.max(y, m + v * s.rh)) + 7 * u
  const f = foot(s, x, w, s.bottom, true), room = f - 4 * u - y
  const lh = s.songs.length ? Math.min(room * 0.55, s.songs.length * 3 * u) + 3 * u : 0
  const text = own || s.title
  if (text) {
    const t = fitTitle(text, HEAD, { max: (own ? 15 : 36) * u, width: w, height: room - lh, lines: 60, lead: 1.1 })
    // Der große Text sitzt unten auf den Angaben, dazwischen bleibt Luft zum Cover.
    const last = t.lines[t.lines.length - 1], tall = (titleTop(t.lines[0]) + (t.lines.length - 1) * 1.1 + Math.max(inkLow(last, 'head'), 0.1)) * t.size
    let ty = y + Math.max(0, room - lh - tall)
    t.lines.forEach((l, i) => { ty += (i ? 1.1 : titleTop(l)) * t.size; if (l) b.text('titel', l, x, ty, t.size, 'head', c.ink, { tracking: HEAD.tracking }) })
  }
  if (lh) b.items.push(...listOf(s, x, w, y + room - lh + 3 * u, lh - 3 * u).items)
  return { width: W, height: H, items: b.items }
}

/** „Szenen“: drei Filmbilder aus dem Cover, jedes näher dran, mit Titel wie im Abspann. */
export function szenen(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), k = 0.37, gap = 1.3 * s.u
  return frame(s, W, H, {
    height: (v) => 3 * v * k + 2 * gap, center: true, max: 15, lines: 2, gap: 6,
    art: (x, y, v) => [[1, 0.3], [0.84, 0.5], [0.68, 0.62]].forEach(([zoom, cy], i) => picture(s, img, x, y + i * (v * k + gap), v, v * k, img ? cut(img, 1 / k, zoom, 0.5, cy) : undefined, { contrast: 14, grain: 22 })),
  })
}

/** „Bänder“: Das Cover ist in drei Bänder geteilt, dazwischen steht der Titel. */
export function baender(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), r = s.rh / s.rw, pad = 2.2 * s.u
  const head = (v: number) => big(s.caps, v, v * 0.19, 2, v * 0.3), strip = (v: number) => { const t = head(v); return t.height ? t.height + 2 * pad : pad }
  return frame(s, W, H, {
    height: (v) => v * r + 2 * strip(v), title: false, center: true,
    art: (x, y, v) => {
      const t = head(v), g = strip(v), h = (v * r) / 3
      for (let i = 0; i < 3; i++) {
        picture(s, img, x, y + i * (h + g), v, h, { x: 0, y: i / 3, w: 1, h: 1 / 3 })
        if (i < 2) drawBig(s, t, x, y + i * (h + g) + h + pad, s.c.ink, v)
      }
    },
  })
}

/** „Kacheln“: neun Bilder, abwechselnd das ganze Cover und Ausschnitte daraus. */
export function kacheln(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), g = 1.1 * s.u, near = [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]
  return frame(s, W, H, {
    height: (v) => v,
    art: (x, y, v) => {
      const k = (v - 2 * g) / 3
      for (let i = 0; i < 9; i++) picture(s, img, x + (i % 3) * (k + g), y + Math.floor(i / 3) * (k + g), k, k, !img ? undefined : i % 2 ? cut(img, 1, 0.5, near[(i - 1) / 2][0], near[(i - 1) / 2][1]) : cut(img, 1))
    },
  })
}

/** „Riesig“: Der Titel nimmt sich oben so viel Platz wie möglich, das Cover steht darunter. */
export function riesig(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), { u, m } = s, o: Words = { max: 70, lines: 4 }
  const full = s.wide ? Math.min(s.bottom - m, s.inner * 0.46) : Math.min(s.inner, (s.bottom - m) * 0.66)
  const at = (v: number) => (s.wide ? { w: s.inner - v * s.rw - 6 * u, end: s.bottom } : { w: s.inner, end: s.bottom - v * s.rh - 4.5 * u })
  const v = coverSize(full, full * 0.3, 1.6 * u, (q) => { const p = at(q); return words(s, m, p.w, m, p.end, false, o) }), p = at(v)
  picture(s, img, W - m - v * s.rw - (s.wide ? 0 : (s.inner - v * s.rw) / 2), s.wide ? (m + s.bottom - v * s.rh) / 2 : s.bottom - v * s.rh, v * s.rw, v * s.rh)
  words(s, m, p.w, m, p.end, true, o)
  return { width: W, height: H, items: s.b.items }
}

/** „Echo“: Der Titel läuft als Muster über das ganze Blatt, das Cover liegt darauf. */
export function echo(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img), { u, m, b, c, inner } = s, font: FontKey = 'display'
  const f = foot(s, m, inner, s.bottom, true)
  const lh = s.songs.length ? listOf(s, m, inner, 0, H * 0.42).bottom + 3 * u : 0, nh = artist(s, m, inner, 0, false)
  const y1 = f - 3.4 * u - lh, end = y1 - nh - (nh ? 4 * u : 0), zone = end - m
  if (s.caps) {
    const size = largestTitle((q) => measure(s.caps, font, q, BIG.tracking) <= inner, Math.min(17 * u, zone * 0.24))
    // Kurze Titel stehen mehrmals nebeneinander.
    let line = s.caps
    while (line.length < 200 && measure(`${line} ${s.caps}`, font, size, BIG.tracking) <= inner) line += ` ${s.caps}`
    const top = inkTop(line, font), low = titleDrop(line, 0), step = (Math.max(0.8, top + low) + 0.12 + titleLead()) * size
    const n = Math.max(1, Math.min(60, Math.floor((zone - (top + low) * size) / step) + 1)), air = n > 1 ? Math.min(step * 1.5, (zone - (top + low) * size) / (n - 1)) : step
    for (let i = 0; i < n; i++) {
      b.text('titel', line, m + (inner - measure(line, font, size, BIG.tracking)) / 2, m + top * size + i * air, size, font, i && n > 2 ? b2(c.ink, c.paper) : c.ink, { tracking: BIG.tracking })
      Object.assign(b.items[b.items.length - 1], { deco: true })
    }
  }
  const v = Math.min(inner * 0.7, zone * 0.7)
  picture(s, img, (W - v * s.rw) / 2, m + (zone - v * s.rh) / 2, v * s.rw, v * s.rh)
  artist(s, m, inner, y1 - nh, true)
  if (lh) b.items.push(...listOf(s, m, inner, y1 + 3 * u, lh - 3 * u + 0.01).items)
  return { width: W, height: H, items: b.items }
}

/** „Galerie“: kleines Cover mit viel Luft, darunter ein stilles Schild. */
export function galerie(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = single(doc, W, H, img)
  return frame(s, W, H, { height: (v) => v * s.rh / s.rw, full: s.wide ? 0.8 : 0.66, top: H > W * 1.25 ? 13 : 0, gap: 13, max: 5.5, lines: 2, center: true, art: (x, y, v) => { const k = v / Math.max(s.rw, 0.01); s.b.cover(img, x, y, k) } })
}
