import { autoCount, autoTotal, parseLength } from '../../lib/time'
import { builder } from '../builder'
import { colorsFor, contrast } from '../color'
import type { Look } from '../../collage/types'
import { artistCaps, artistFont, artistScale, inkTop, measure, titleAlign, titleCaps, titleDrop, titleLead, titleTop, signRoom } from '../fonts'
import { layoutSongs } from '../songs'
import { coverSize, fitText, fitTitle, largest, largestTitle, wrap, type Style } from '../text'
import type { AlbumDoc, FontKey, ImageAsset, Scene } from '../types'

/** Vorlagen nach aktuellen Tourplakaten und Rap-Postern. */

export const BIG: Style = { font: 'display', tracking: -0.015 }
const HEAD: Style = { font: 'head', tracking: -0.028 }
const BODY: Style = { font: 'regular' }
const lead = (l: string) => Math.max(0.86, inkTop(l, 'display') + 0.1 + titleLead())

export function setup(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null) {
  const c = colorsFor(doc, img), b = builder(W, H, c), { u } = b
  const m = 6.5 * u
  return {
    c, b, u, m, inner: W - 2 * m, bottom: H - m - signRoom() * u, wide: W > H * 1.12,
    songs: doc.tracks.filter((t) => t.title.trim()),
    title: doc.title.trim(), artist: doc.artist.trim(), own: doc.customText.trim(),
    caps: titleCaps(doc.title.trim()),
    code: doc.spotify.show ? doc.spotify.path : null,
    chips: doc.showPalette ? doc.palette : [],
    facts: [doc.release.trim() || doc.year.trim(), doc.countText ?? autoCount(doc), doc.totalText ?? autoTotal(doc), doc.label.trim()].map((s) => s.trim()).filter(Boolean),
    rw: img ? img.width / Math.max(img.width, img.height) : 1, rh: img ? img.height / Math.max(img.width, img.height) : 1,
  }
}
export type Setup = ReturnType<typeof setup>

/** Größter Versalientitel in Breite, Höhe und Zeilenzahl; Wörter bleiben ganz. */
export function big(text: string, w: number, h: number, lines: number, max: number) {
  if (!text) return { size: 0, lines: [] as string[], height: 0 }
  const tall = (l: string[], s: number) => (inkTop(l[0], 'display') + l.slice(1).reduce((a, x) => a + lead(x), 0) + titleDrop(l[l.length - 1], 0)) * s
  const size = largestTitle((s) => {
    const l = s > 0 ? wrap(text, BIG, s, w) : []
    return l.length > 0 && l.length <= lines && !text.split(/\s+/).some((x) => measure(x, 'display', s, BIG.tracking) > w) && tall(l, s) <= h
  }, max)
  const l = wrap(text, BIG, size, w)
  return { size, lines: l, height: tall(l, size) }
}
export function drawBig(s: Setup, t: ReturnType<typeof big>, x: number, y: number, fill: string, w?: number) {
  t.lines.forEach((l, i) => {
    y += (i ? lead(l) : inkTop(l, 'display')) * t.size
    s.b.text('titel', l, w === undefined ? x : x + (w - measure(l, 'display', t.size, BIG.tracking)) / 2, y, t.size, 'display', fill, { tracking: BIG.tracking })
  })
}

/**
 * Fuß auf der Grundlinie: eigener Text, Angaben, Farben und Spotify-Code.
 * Gibt die Oberkante zurück; draw = false misst nur.
 */
export function foot(s: Setup, x: number, w: number, bottom: number, draw: boolean, o: { center?: boolean; font?: FontKey; caps?: boolean } = {}): number {
  const { b, u, c } = s
  let y = bottom
  const codeW = s.code ? Math.min(17 * u, w * 0.4) : 0
  const codeGap = codeW ? codeW + 3 * u : 0
  const chip = Math.min(2.2 * u, (w - codeGap) / Math.max(1, s.chips.length) / 1.25), gap = chip / 4, chipsW = s.chips.length ? s.chips.length * (chip + gap) - gap : 0
  const center = o.center && !codeW
  const left = w - (codeW ? codeW + 3 * u : 0)
  const facts = o.caps ? s.facts.map((f) => f.toLocaleUpperCase('de')) : s.facts
  const font = o.font ?? 'medium'
  let top = bottom
  if (s.code && draw) b.code(s.code, x + w - codeW, bottom, codeW)
  if (codeW) top = bottom - codeW / 6
  if (chipsW) {
    if (draw) b.chips(s.chips, center ? x + (w - chipsW) / 2 : x, y - chip, chip, gap)
    y -= chip + 1.7 * u
    top = Math.min(top, y + 1.7 * u)
  }
  if (facts.length) {
    const line = facts.join('   ')
    const size = largest((q) => q > 0 && wrap(line, { font }, q, left).length <= 3 && !facts.some((f) => f.split(' ').some((p) => measure(p, font, q) > left)), 1.65 * u)
    // Angaben nur zwischen den Feldern trennen
    const lines: string[] = []
    for (const f of facts) { const l = lines[lines.length - 1]; if (l && measure(`${l}   ${f}`, font, size) <= left) lines[lines.length - 1] = `${l}   ${f}`; else lines.push(...wrap(f, { font }, size, left)) }
    lines.forEach((l, i) => { if (draw) b.text('fakt', l, center ? x + (left - measure(l, font, size)) / 2 : x, y - (lines.length - 1 - i) * size * 1.4, size, font, c.ink) })
    y -= (lines.length - 1) * size * 1.4 + size * 0.74
    top = Math.min(top, y)
    y -= 1.8 * u
  }
  if (s.own) {
    const t = fitText(s.own, BODY, { max: 1.6 * u, width: left, height: 7 * u, lines: 60, lead: 1.4 }), lines = wrap(s.own, BODY, t.size, left)
    lines.forEach((l, i) => { if (draw && l) b.text('eigen', l, center ? x + (left - measure(l, 'regular', t.size)) / 2 : x, y - (lines.length - 1 - i) * t.size * 1.4 - t.size * 0.2, t.size, 'regular', c.ink) })
    top = Math.min(top, y - (lines.length - 1) * t.size * 1.4 - t.size * 0.95)
  }
  return top
}

const STAR = 'M180 0 L222 128 L356 128 L248 208 L290 338 L180 258 L70 338 L112 208 L4 128 L138 128 Z'

/** „Tour“: Cover randlos in Schwarzweiß, läuft in Schwarz aus; Riesentitel darüber, Songs wie Tourtermine. */
export function tour(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = setup(doc, W, H, img), { b, c, u, m, songs } = s
  const dark = contrast(c.paper, '#ffffff') > 3
  const pick = doc.palette.filter((p) => sat(p) > 0.5 && Math.max(...[1, 3, 5].map((i) => parseInt(p.slice(i, i + 2), 16))) > 90).sort((a, z) => sat(z) - sat(a))[0]
  const hot = readable(pick ?? (dark ? '#ff3b26' : '#d4200c'), c.paper, 4.6)
  // Quer mit langer Liste: ein schmalerer Ausschnitt des Covers macht Platz.
  const part = s.wide && (songs.length > 18 || songs.reduce((a, t) => a + t.title.length, 0) > 420) ? 0.62 : 1
  const x = s.wide ? H * s.rw * part + 5 * u : m, w = W - m - x
  const f = foot(s, x, w, s.bottom, false, { caps: true, font: 'bold' })
  const list = (y: number, h: number) => {
    const loud = layoutSongs(songs, { x, y, w, h }, { max: 2.5 * u, gutter: 4 * u, maxCols: 2, ink: hot, muted: hot, font: 'bold', caps: true, leader: true })
    // Sehr viele oder sehr lange Songs: ruhiger setzen, damit sie lesbar bleiben
    return loud.size >= 1.5 * u ? loud : layoutSongs(songs, { x, y, w, h }, { max: 1.7 * u, gutter: 3.4 * u, maxCols: 3, ink: hot, muted: hot, font: 'medium' })
  }
  const name = artistCaps(s.artist), nf = artistFont('bold')
  const block = (th: number) => {
    const t = big(s.caps, w, th, 3, 40 * u), n = name ? fitText(name, { font: nf, tracking: -0.01 }, { max: 2.9 * u * artistScale(), width: w, lines: 2, lead: 1.1 }) : null
    return { t, n, nh: n ? n.lines.length * n.size * 1.1 + 1.6 * u : 0 }
  }
  const listH = (th: number, top: number) => { const k = block(th); return { ...k, y: top + k.nh + k.t.height + (k.t.height ? 3 * u : 0) } }
  // Der Titel gibt so viel Platz ab, bis die Songs lesbar sind.
  const min = s.wide ? m : Math.max(m, W * s.rh * 0.62)
  let th = s.wide ? H * 0.4 : H * 0.2, top = min
  for (let i = 0; i < 24; i++) {
    const p = listH(th, 0), need = songs.length ? list(0, 1e6).bottom : 0
    const room = f - 3 * u - p.y
    top = Math.max(min, Math.min(room - need, s.wide ? 1e6 : W * s.rh * 0.86))
    if (s.wide) top = Math.max(m, Math.min(top, H * 0.3))
    if (!songs.length || list(0, f - 3 * u - (top + p.y)).size >= 1.75 * u) break
    if (i > 8) top = Math.max(m, min - (i - 8) * 3 * u)
    th *= 0.93
  }
  for (let i = 0; i < 20 && songs.length && list(0, f - 3 * u - (top + listH(th, 0).y)).size < 1.7 * u && top > m; i++) top = Math.max(m, top - 2 * u)
  if (img) {
    const box = s.wide ? H : W
    b.items.push({ kind: 'image', x: 0, y: 0, w: box * s.rw * part, h: box * s.rh, assetId: img.id, deco: true, ...(part < 1 ? { crop: { x: (1 - part) / 2, y: 0, w: part, h: 1 } } : {}), fx: { tone: 'sw', contrast: 45, grain: 24 } })
  } else b.items.push({ kind: 'rect', x: 0, y: 0, w: s.wide ? H * part : W, h: s.wide ? H : W, fill: c.blank, deco: true })
  const p = listH(th, top)
  p.n?.lines.forEach((l, i) => b.text('künstler', l, x, top + ((nf === 'head' ? titleTop(l) : 0.74) + i * 1.1) * p.n!.size, p.n!.size, nf, c.ink, { tracking: -0.01 }))
  drawBig(s, p.t, x, top + p.nh, hot)
  b.items.push(...list(p.y, f - 3 * u - p.y).items)
  foot(s, x, w, s.bottom, true, { caps: true, font: 'bold' })
  const end = W * s.rh
  return { width: W, height: H, items: b.items, ...(s.wide || !img ? {} : { shade: { from: Math.max(0, Math.min(top - 14 * u, end - 45 * u)), to: Math.min(end, top + p.nh + p.t.height * 0.75) } }) }
}
/** Hellt eine Farbe auf oder dunkelt sie ab, bis sie auf dem Papier gut lesbar ist */
function readable(color: string, paper: string, k: number) {
  const to = contrast(paper, '#ffffff') > contrast(paper, '#000000') ? 255 : 0
  let v = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)), h = color
  for (let i = 0; i < 20 && contrast(h, paper) < k; i++) { v = v.map((x) => x + (to - x) * 0.1); h = '#' + v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('') }
  return h
}
const sat = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = Math.max(...v); return a ? (a - Math.min(...v)) / a : 0 }

/** „Kopie“: Fanzine vom Kopierer. Gerastertes Cover, gotischer Titel, rote Schrift an den Seiten. */
export function kopie(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = setup(doc, W, H, img), { b, c, u, m, songs, inner } = s
  const red = contrast(c.paper, '#c4160c') > 2.6 ? '#c4160c' : contrast(c.paper, '#ff4a3d') > 2.6 ? '#ff4a3d' : c.ink
  const star = 3.4 * u
  const f = foot(s, m, inner, s.bottom, false, { center: true })
  const side = 4.6 * u
  // Quer bekommt die Songliste bei langen Alben mehr Breite.
  const wk = songs.length > 20 || s.caps.length > 40 ? 0.72 : 1
  const x = s.wide ? m + ((s.bottom - m)) * wk * s.rw + 2 * side + 3 * u : m, w = W - m - x
  const ff = s.wide ? foot(s, x, w, s.bottom, false) : f
  const t = big(s.caps, w - 2 * star - 4 * u, s.wide ? H * 0.24 : H * 0.13, s.caps.length > 40 ? 3 : 2, 22 * u)
  const head = m + Math.max(t.height, star)
  const list = (y: number) => layoutSongs(songs, { x, y, w, h: ff - 3 * u - y }, { max: 2 * u, gutter: 4 * u, maxCols: 3, ink: c.ink, muted: red, font: 'medium' })
  const full = s.wide ? ((s.bottom - m)) * wk : Math.min(inner - 2 * side, (ff - head) * 0.86)
  const top = s.wide ? m : head + 3.4 * u
  const box = s.wide ? full : coverSize(full, full * 0.32, 1.62 * u, (v) => list(top + v * s.rh + 3.4 * u).size)
  const cx = s.wide ? m + side : (W - box * s.rw) / 2
  if (img) b.items.push({ kind: 'image', x: cx, y: top, w: box * s.rw, h: box * s.rh, assetId: img.id, fx: { tone: 'kopie', contrast: 35, halftone: 14 } })
  else b.items.push({ kind: 'rect', x: cx, y: top, w: box, h: box, fill: c.blank })
  drawBig(s, t, x, m, c.ink, w)
  for (const sx of [x, x + w - star]) b.items.push({ kind: 'path', x: sx, y: m, w: star, h: star * 0.95, d: STAR, fill: red })
  // Seitlich hochkant: Künstler links, Titel rechts
  const name = s.artist.toLocaleUpperCase('de')
  ;[[name, cx - 1.5 * u], [s.title.toLocaleUpperCase('de'), cx + box * s.rw + 1.5 * u + 2.3 * u]].forEach(([text, tx]) => {
    if (!text) return
    const size = fitText(text as string, { font: 'bold', tracking: 0.02 }, { max: 3 * u, width: box * s.rh, lines: 1, lead: 1 }).size
    b.text('seite', text as string, tx as number, top + box * s.rh, size, 'bold', red, { tracking: 0.02, up: true })
  })
  b.items.push(...list(s.wide ? head + 4 * u : top + box * s.rh + 3.4 * u).items)
  foot(s, x, w, s.bottom, true, { center: !s.wide })
  return { width: W, height: H, items: b.items }
}

/** „Player“: das Album, wie es gerade läuft. Unscharfes Cover als Grund, Fortschritt und Tasten. */
export function player(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = setup(doc, W, H, img), { b, c, u, m, songs } = s
  const pad = s.wide ? m : 9.5 * u, nf = artistFont('regular')
  const full = s.wide ? Math.min((s.bottom - m), (W - 2 * m) * 0.5) : W - 2 * pad
  const block = (x: number, y: number, w: number, draw: boolean) => {
    const t = s.title ? fitTitle(s.title, HEAD, { max: 5.4 * u, width: w, lines: 2, lead: 1.06 }) : null
    t?.lines.forEach((l, i) => { y += (i ? 1.06 : titleTop(l)) * t.size; if (draw) b.text('titel', l, x, y, t.size, 'head', c.ink, { tracking: HEAD.tracking }) })
    if (t) y += titleDrop(t.lines[t.lines.length - 1]) * t.size
    if (s.artist) {
      const a = fitText(s.artist, { font: nf }, { max: 3.1 * u * artistScale(), width: w, lines: 2, lead: 1.15 })
      y += 1.8 * u
      a.lines.forEach((l, i) => { y += (i ? 1.15 : nf === 'head' ? titleTop(l) : 0.72) * a.size; if (draw) b.text('künstler', l, x, y, a.size, nf, c.muted) })
    }
    // Der Fortschritt steht im Goldenen Schnitt des ersten Songs.
    const first = songs[0]?.length ?? '', sec = parseLength(first), at = sec === null ? '' : `${Math.floor((sec * 0.38) / 60)}:${String(Math.round(sec * 0.38) % 60).padStart(2, '0')}`
    y += 3.6 * u
    if (draw) {
      b.items.push({ kind: 'rect', x, y: y - 0.18 * u, w, h: 0.36 * u, fill: b2(c.ink, c.paper) }, { kind: 'rect', x, y: y - 0.18 * u, w: w * 0.38, h: 0.36 * u, fill: c.ink, deco: true })
      b.items.push({ kind: 'path', x: x + w * 0.38 - 0.85 * u, y: y - 0.85 * u, w: 1.7 * u, h: 1.7 * u, d: DOT, fill: c.ink, deco: true })
    }
    y += 2.8 * u
    const ts = 1.45 * u
    if (draw && at) { b.text('uhr', at, x, y, ts, 'medium', c.muted, { tnum: true }); b.text('uhr', first, x + w, y, ts, 'medium', c.muted, { tnum: true, right: true }) }
    y += 1.2 * u
    const h = 5.4 * u, mid = x + w / 2, cy = y + h / 2
    if (draw) {
      const icon = (d: string, ix: number, k: number) => b.items.push({ kind: 'path', x: ix - k / 2, y: cy - k / 2, w: k, h: k, d, fill: c.ink })
      icon(PAUSE, mid, h); icon(PREV, mid - 10 * u, 3.7 * u); icon(NEXT, mid + 10 * u, 3.7 * u)
    }
    y += h + 3.6 * u
    const f = foot(s, x, w, s.bottom, draw)
    const l = layoutSongs(songs, { x, y, w, h: f - 3 * u - y }, { max: 1.9 * u, gutter: 4 * u, maxCols: s.wide ? 2 : 3, ink: c.ink, muted: c.muted })
    if (draw) b.items.push(...l.items)
    return songs.length ? l.size : y <= f - 1 * u ? 1e9 : 1 / (1 + y - f)
  }
  const at = (v: number) => (s.wide ? { x: m + v * s.rw + 6 * u, y: m, w: W - 2 * m - v * s.rw - 6 * u } : { x: pad, y: pad + v * s.rh + 4.6 * u, w: W - 2 * pad })
  const v = coverSize(full, full * 0.3, 1.6 * u, (q) => { const p = at(q); return block(p.x, p.y, p.w, false) })
  b.cover(img, s.wide ? m : (W - v * s.rw) / 2, s.wide ? (m + s.bottom - v * s.rh) / 2 : pad, v)
  const p = at(v)
  block(p.x, p.y, p.w, true)
  return { width: W, height: H, items: b.items }
}
/** Abgeschwächte Schriftfarbe */
export const b2 = (ink: string, paper: string) => { const p = [1, 3, 5].map((i) => [parseInt(ink.slice(i, i + 2), 16), parseInt(paper.slice(i, i + 2), 16)]); return '#' + p.map(([a, z]) => Math.round(a * 0.4 + z * 0.6).toString(16).padStart(2, '0')).join('') }
const DOT = 'M180 0 C280 0 360 80 360 180 C360 280 280 360 180 360 C80 360 0 280 0 180 C0 80 80 0 180 0 Z'
const PAUSE = 'M180 0 C280 0 360 80 360 180 C360 280 280 360 180 360 C80 360 0 280 0 180 C0 80 80 0 180 0 Z M122 110 L122 250 L160 250 L160 110 Z M200 110 L200 250 L238 250 L238 110 Z'
const PREV = 'M20 50 L70 50 L70 310 L20 310 Z M340 50 L340 310 L90 180 Z'
const NEXT = 'M340 50 L290 50 L290 310 L340 310 Z M20 50 L20 310 L270 180 Z'

/** „Schnitt“: Das Cover ist in Streifen geschnitten und versetzt, viel Weiß, breite Titelschrift. */
export const schnitt = (doc: AlbumDoc, W: number, H: number, img: ImageAsset | null) => blatt(doc, W, H, img, 6.4, { slices: 40 })
/** „Pur“: dasselbe ruhige Blatt mit unversehrtem Cover; die Titelschrift trägt den Charakter. */
export const pur = (doc: AlbumDoc, W: number, H: number, img: ImageAsset | null) => blatt(doc, W, H, img, 7.4)

function blatt(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null, head: number, fx?: Partial<Look>): Scene {
  const s = setup(doc, W, H, img), { b, c, u, m, songs } = s
  const side = m + 5 * u, nf = artistFont('medium'), align = titleAlign()
  const full = s.wide ? Math.min((s.bottom - m), W * 0.48) : W - 2 * side
  const block = (x: number, y: number, w: number, draw: boolean) => {
    const put = (role: string, l: string, size: number, font: FontKey, tracking = 0) =>
      b.text(role, l, x + (w - measure(l, font, size, tracking)) * { links: 0, mitte: 0.5, rechts: 1 }[align], y, size, font, c.ink, { tracking })
    // Einzeilig bleibt das Cover groß; erst lange Titel brechen um.
    const fit = (lines: number) => fitTitle(s.title, HEAD, { max: head * u, width: w, lines, lead: 1.08 })
    const one = s.title ? fit(1) : null, t = one && one.size < head * u * 0.62 ? fit(3) : one
    t?.lines.forEach((l, i) => { y += (i ? 1.08 : titleTop(l)) * t.size; if (draw) put('titel', l, t.size, 'head', HEAD.tracking) })
    if (t) y += titleDrop(t.lines[t.lines.length - 1]) * t.size
    if (s.artist) {
      const a = fitText(s.artist, { font: nf }, { max: 2.6 * u * artistScale(), width: w, lines: 2, lead: 1.15 })
      y += 2.6 * u
      a.lines.forEach((l, i) => { y += (i ? 1.15 : nf === 'head' ? titleTop(l) : 0.72) * a.size; if (draw) put('künstler', l, a.size, nf) })
      if (nf === 'head') y += titleDrop(a.lines[a.lines.length - 1]) * a.size
    }
    y += 4 * u
    const f = foot(s, x, w, s.bottom, draw)
    const l = layoutSongs(songs, { x, y, w, h: f - 3 * u - y }, { max: 1.85 * u, gutter: 4 * u, maxCols: s.wide ? 2 : 3, ink: c.ink, muted: c.muted })
    if (draw) b.items.push(...l.items)
    return songs.length ? l.size : y <= f - 1 * u ? 1e9 : 1 / (1 + y - f)
  }
  const at = (v: number) => (s.wide ? { x: side + v * s.rw + 9 * u, y: m, w: W - m - side - v * s.rw - 9 * u } : { x: m, y: m + v * s.rh + 5 * u, w: W - 2 * m })
  const v = coverSize(full, full * 0.3, 1.6 * u, (q) => { const p = at(q); return block(p.x, p.y, p.w, false) })
  const x = s.wide ? side : (W - v * s.rw) / 2, y = s.wide ? (m + s.bottom - v * s.rh) / 2 : m
  if (img && fx) b.items.push({ kind: 'image', x, y, w: v * s.rw, h: v * s.rh, assetId: img.id, fx })
  else b.cover(img, x, y, v)
  const p = at(v)
  block(p.x, p.y, p.w, true)
  return { width: W, height: H, items: b.items }
}

/** „Nebel“: kleines Cover vor seiner eigenen Unschärfe, alles auf der Mittelachse, Titel dreifach. */
export function nebel(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = setup(doc, W, H, img), { b, c, u, m, songs } = s
  const x = s.wide ? W * 0.5 + 2 * u : m, w = W - m - x
  const mid = (text: string, y: number, size: number, font: FontKey, fill: string, role: string, tracking = 0) => b.text(role, text, x + (w - measure(text, font, size, tracking)) / 2, y, size, font, fill, { tracking })
  const name = s.artist, nf = artistFont('medium')
  let y = m
  if (name) {
    const a = fitText(name, { font: nf }, { max: 2.6 * u * artistScale(), width: w, lines: 2, lead: 1.15 })
    a.lines.forEach((l, i) => mid(l, y + ((nf === 'head' ? titleTop(l) : 0.74) + i * 1.15) * a.size, a.size, nf, c.ink, 'künstler'))
    y += a.lines.length * a.size * 1.15 + 2.4 * u
  }
  // Dreimal untereinander, wenn der Titel in eine Zeile passt
  const one = s.caps ? fitTitle(s.caps, BIG, { max: 13 * u, width: w, lines: 1, lead: 1 }).size : 0
  const rep = one > 4.6 * u ? 3 : 1
  const t = big(s.caps, w, (s.wide ? 0.42 : 0.3) * H / (rep > 1 ? 3.1 : 1), rep > 1 ? 1 : 3, 13 * u)
  for (let i = 0; i < (t.lines.length ? rep : 0); i++) { drawBig(s, t, x, y, i === 1 || rep === 1 ? c.ink : b2(c.ink, c.paper), w); y += t.height + 1.1 * u }
  y += 3 * u
  const f = foot(s, x, w, s.bottom, false, { center: true })
  const lw = s.wide ? w : Math.min(w, 74 * u), lx = x + (w - lw) / 2
  const list = (v: number) => layoutSongs(songs, { x: lx, y: v, w: lw, h: f - 3 * u - v }, { max: 1.9 * u, gutter: 5 * u, maxCols: 2, ink: c.ink, muted: c.muted })
  if (s.wide) {
    const v = Math.min((s.bottom - m), W * 0.5 - m - 4 * u)
    b.cover(img, m + (W * 0.5 - 4 * u - m - v * s.rw) / 2, (m + s.bottom - v * s.rh) / 2, v)
    b.items.push(...list(y).items)
  } else {
    const full = Math.min(56 * u, (f - y) * 0.75)
    const v = coverSize(full, full * 0.4, 1.6 * u, (q) => (songs.length ? list(y + q * s.rh + 4 * u).size : 1e9))
    b.cover(img, (W - v * s.rw) / 2, y, v)
    b.items.push(...list(y + v * s.rh + 4 * u).items)
  }
  foot(s, x, w, s.bottom, true, { center: true })
  return { width: W, height: H, items: b.items }
}

/** „Etikett“: Streetwear-Label mit Rahmen, Feldern und Strichcode auf abgenutztem Grund. */
export function etikett(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const s = setup(doc, W, H, img), { b, c, u, m, songs, inner } = s
  const line = 0.22 * u, pad = 2.2 * u
  const rule = (x: number, y: number, w: number, h: number) => b.items.push({ kind: 'rect', x, y, w, h, fill: c.ink, deco: true })
  const top = m, bottom = s.bottom, right = W - m
  rule(m, top, inner, line); rule(m, bottom - line, inner, line); rule(m, top, line, bottom - top); rule(right - line, top, line, bottom - top)
  // Kopfzeile: Künstler, darunter der Titel über die volle Breite
  const caps = s.artist.toLocaleUpperCase('de'), nc = artistCaps(s.artist), nf = artistFont('bold')
  const a = nc ? fitText(nc, { font: nf, tracking: -0.01 }, { max: 2.6 * u * artistScale(), width: inner * 0.62 - 2 * pad, lines: 2, lead: 1.1 }) : null
  const row = Math.max(a ? a.lines.length * a.size * 1.1 : 0, 2.6 * u) + 2 * pad * 0.8
  a?.lines.forEach((l, i) => b.text('künstler', l, m + pad, top + pad * 0.8 + ((nf === 'head' ? titleTop(l) : 0.86) + i * 1.1) * a.size, a.size, nf, c.ink, { tracking: -0.01 }))
  const year = doc.year.trim() || doc.release.trim()
  if (year) { const y = fitText(year, { font: 'bold', tnum: true }, { max: 2.6 * u, width: inner * 0.36 - pad, lines: 1, lead: 1 }); b.text('jahr', year, right - pad, top + pad * 0.8 + 0.86 * y.size, y.size, 'bold', c.ink, { tnum: true, right: true }) }
  rule(m, top + row, inner, line)
  const t = big(s.caps, inner - 2 * pad, H * (s.wide ? 0.2 : 0.17), 3, 30 * u)
  drawBig(s, t, m + pad, top + row + pad * 1.15, c.ink)
  const y0 = top + row + (t.height ? t.height + 2.3 * pad : 0)
  if (t.height) rule(m, y0, inner, line)
  // Fuß mit Strichcode, Angaben und Spotify-Code
  const factsFont: Style = { font: 'medium' }
  const barW = 24 * u, footW = inner - 2 * pad - barW - 3 * u - (s.code ? 20 * u : 0)
  const text = [...s.facts, ...(s.own ? [s.own] : [])].join('\n')
  const fs = text ? largest((q) => q > 0 && wrap(text, factsFont, q, footW).length * q * 1.35 <= 11 * u, 1.55 * u) : 0
  const fl = text ? wrap(text, factsFont, fs, footW) : []
  const footH = Math.max(7 * u, fl.length * fs * 1.35) + 2 * pad
  const yf = bottom - footH
  rule(m, yf, inner, line)
  fl.forEach((l, i) => l && b.text('fakt', l, m + pad, yf + pad + (0.8 + i * 1.35) * fs, fs, 'medium', c.ink))
  if (s.code) b.code(s.code, m + pad + footW + 1.5 * u, bottom - pad, 18 * u)
  let bx = right - pad - barW, k = 7
  for (const ch of (s.caps + caps + 'POSTER').repeat(9)) {
    k = (k * 31 + ch.codePointAt(0)!) % 9973
    const bw = (0.16 + (k % 4) * 0.15) * u, gap = (0.2 + ((k >> 3) % 3) * 0.14) * u
    if (bx + bw > right - pad) break
    b.items.push({ kind: 'rect', x: bx, y: yf + pad, w: bw, h: footH - 2 * pad, fill: c.ink })
    bx += bw + gap
  }
  // Mitte: Cover und Songs, durch eine Linie getrennt
  const h = yf - y0
  if (s.wide || H < W * 1.2) {
    const v = Math.min((h - 2 * pad) / s.rh, inner * 0.45)
    img ? b.items.push({ kind: 'image', x: m + pad, y: y0 + pad, w: v * s.rw, h: v * s.rh, assetId: img.id, fx: { tone: 'sw', contrast: 45, glitch: 0, grain: 26 } }) : b.items.push({ kind: 'rect', x: m + pad, y: y0 + pad, w: v, h: v, fill: c.blank })
    const lx = m + 2 * pad + v * s.rw
    b.items.push({ kind: 'rect', x: lx, y: y0, w: right - lx, h, fill: c.ink, deco: true })
    b.items.push(...layoutSongs(songs, { x: lx + pad, y: y0 + pad, w: right - lx - 2 * pad, h: h - 2 * pad }, { max: 2 * u, gutter: 3.5 * u, maxCols: 3, ink: c.paper, muted: c.paper, font: 'medium', caps: true }).items)
  } else {
    const full = Math.min(inner - 2 * pad, h * 0.74 / s.rh)
    const list = (v: number) => layoutSongs(songs, { x: m + pad, y: y0 + 3 * pad + v * s.rh, w: inner - 2 * pad, h: h - 4 * pad - v * s.rh }, { max: 1.9 * u, gutter: 3.5 * u, maxCols: songs.length > 24 ? 3 : 2, ink: c.paper, muted: c.paper, font: 'medium', caps: true })
    const v = coverSize(full, full * 0.45, 1.55 * u, (q) => (songs.length ? list(q).size : 1e9))
    img ? b.items.push({ kind: 'image', x: m + pad, y: y0 + pad, w: v * s.rw, h: v * s.rh, assetId: img.id, fx: { tone: 'sw', contrast: 45, grain: 26 } }) : b.items.push({ kind: 'rect', x: m + pad, y: y0 + pad, w: v, h: v, fill: c.blank })
    // Schmaleres Cover: der Rest der Zeile bekommt den Künstler hochkant
    const rest = inner - 3 * pad - v * s.rw
    if (rest > 6 * u && caps) {
      const caps = titleCaps(s.artist)
      const size = fitText(caps, BIG, { max: Math.min(rest * 1.1, 20 * u), width: v * s.rh, lines: 1, lead: 1 }).size
      b.text('seite', caps, m + 2 * pad + v * s.rw + Math.min(rest, size * inkTop(caps, 'display')), y0 + pad + v * s.rh, size, 'display', c.ink, { tracking: BIG.tracking, up: true })
    }
    b.items.push({ kind: 'rect', x: m, y: y0 + 2 * pad + v * s.rh, w: inner, h: h - 2 * pad - v * s.rh, fill: c.ink, deco: true })
    b.items.push(...list(v).items)
  }
  return { width: W, height: H, items: b.items }
}
