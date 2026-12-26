import { autoTotal } from '../../lib/time'
import { builder } from '../builder'
import { colorsFor } from '../color'
import { artistFont, artistScale, capHeight, measure, titleDrop, titleTop, signRoom } from '../fonts'
import { layoutSongs } from '../songs'
import { coverSize, fitText, fitTitle, largest, wrap, type Style } from '../text'
import type { AlbumDoc, ImageAsset, Scene } from '../types'

const HEAD: Style = { font: 'head', tracking: -0.02 }
const BODY: Style = { font: 'regular' }

/**
 * Vorlage „Klassik“: großes Cover, darunter Titel und Künstler über einer Linie,
 * Songs links, Eckdaten rechtsbündig.
 */
export function klassik(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const c = colorsFor(doc, img)
  const b = builder(W, H, c)
  const { u } = b
  const wide = W > H * 0.9
  const m = 6.5 * u, bottom = H - m - signRoom() * u, inner = W - 2 * m
  const songs = doc.tracks.filter((t) => t.title.trim())
  const title = doc.title.trim(), artist = doc.artist.trim(), own = doc.customText.trim()
  const code = doc.spotify.show ? doc.spotify.path : null
  const chips = doc.showPalette ? doc.palette : []
  const chip = 2.4 * u, chipGap = 0.6 * u
  const chipsW = chips.length ? chips.length * (chip + chipGap) - chipGap : 0
  const facts = ([
    ['Spielzeit', doc.totalText ?? autoTotal(doc)],
    ['Erschienen', doc.release.trim() || doc.year],
    ['Label', doc.label],
  ] as const).map(([k, v]) => [k, v.trim()] as const).filter(([, v]) => v)

  const name = artistFont('regular')
  /** Textblock für eine Covergröße; draw=false misst nur die Songgröße. */
  const block = (x: number, top: number, w: number, draw: boolean) => {
    let y = top
    if (title) {
      // Einzeilig wirkt ruhiger und lässt den Songs Platz; erst sehr lange Titel brechen um.
      const one = fitTitle(title, HEAD, { max: 6.2 * u, width: w, lines: 1, lead: 1.06 })
      const t = one.size >= 3.7 * u ? one : fitTitle(title, HEAD, { max: 4.8 * u, width: w, lines: 3, lead: 1.06 })
      t.lines.forEach((l, i) => {
        y += i ? t.size * 1.06 : t.size * titleTop(l)
        if (draw) b.text('titel', l, x, y, t.size, 'head', c.ink, { tracking: HEAD.tracking })
      })
      y += titleDrop(t.lines[t.lines.length - 1], 0.3) * t.size
    }
    if (artist || chips.length) {
      const aw = w - (chipsW ? chipsW + 3 * u : 0)
      const a = artist ? fitText(artist, { font: name }, { max: 3.4 * u * artistScale(), width: aw, lines: 2, lead: 1.12 }) : { size: 3.4 * u, lines: [''] }
      a.lines.forEach((l, i) => {
        y += i ? a.size * 1.12 : (title ? 2.7 * u : 0) + 3.4 * u * Math.max(capHeight('regular'), (a.size / (3.4 * u)) * (name === 'head' ? titleTop(l) : 0))
        if (draw && l) b.text('künstler', l, x, y, a.size, name, c.ink)
      })
      if (draw) b.chips(chips, x + w - chipsW, y - chip, chip, chipGap)
    }
    y += 2.5 * u + (artist && name === 'head' ? 1.2 * u : 0)
    if (draw) b.items.push({ kind: 'rect', x, y, w, h: 0.2 * u, fill: c.ink })
    y += 3 * u

    // Eigener Text steht ganz unten über die volle Breite.
    let end = bottom
    if (own) {
      const t = fitText(own, BODY, { max: 1.55 * u, width: w, height: 6 * u, lines: 40, lead: 1.4 })
      const lines = wrap(own, BODY, t.size, w)
      const h = ((lines.length - 1) * 1.4 + 0.96) * t.size
      if (draw) lines.forEach((l, i) => l && b.text('eigen', l, x, bottom - h + t.size * (0.72 + i * 1.4), t.size, 'regular', c.ink))
      end = bottom - h - 2.6 * u
    }

    const factW = (facts.length || code) && !wide ? 17 * u : 0
    const cellW = wide ? w / 3 - 2 * u : factW
    const cellsAt = (fs: number) => facts.map(([k, v]) => ({ k, lines: wrap(v, BODY, fs, cellW) }))
    // Spotify-Code unten in der Spalte der Eckdaten, im Querformat links unter dem Cover.
    const colW = 17 * u
    const factEnd = code && !wide ? end - colW / 6 - 2.4 * u : end
    const factFit = (fs: number) => {
      const lines = cellsAt(fs).map((f) => f.lines.length)
      return facts.every(([, v]) => !v.split(' ').some((word) => measure(word, 'regular', fs, 0, true) > cellW)) &&
        (wide || lines.reduce((h, n) => h + fs * (n * 1.35 + 2.1), 0) - fs * 1.1 <= factEnd - y)
    }
    const factMax = largest(factFit, 1.7 * u)
    const footH = wide && facts.length ? factMax * (1.02 + 1.35 * Math.max(...cellsAt(factMax).map((f) => f.lines.length))) + 3 * u : 0
    const list = layoutSongs(songs, { x, y, w: w - (factW ? factW + 4 * u : 0), h: end - footH - y }, { max: 1.9 * u, gutter: 4 * u, maxCols: wide ? 2 : 3, ink: c.ink, muted: c.muted })
    if (draw) {
      b.items.push(...list.items)
      if (code && !wide) b.code(code, x + w - colW, end, colW)
      // Eckdaten in der Größe der Songliste, damit beide auf einer Zeile beginnen.
      const fs = Math.min(factMax, songs.length ? list.size : factMax)
      const cells = cellsAt(fs)
      if (wide) cells.forEach((f, i) => {
        const fx = x + i * (w / 3), fy = end - footH + 3 * u + fs * 0.75
        b.text('fakt', f.k, fx, fy, fs, 'bold', c.ink)
        f.lines.forEach((l, n) => b.text('fakt', l, fx, fy + (n + 1) * fs * 1.35, fs, 'regular', c.ink, { tnum: true }))
      })
      else {
        let fy = y + fs * 0.78
        for (const f of cells) {
          b.text('fakt', f.k, x + w, fy, fs, 'bold', c.ink, { right: true })
          for (const l of f.lines) { fy += fs * 1.35; b.text('fakt', l, x + w, fy, fs, 'regular', c.ink, { tnum: true, right: true }) }
          fy += fs * 2.1
        }
      }
    }
    return songs.length ? list.size : Infinity
  }

  // Das Cover weicht nur so weit, bis die Songs gut lesbar sind.
  const want = 1.62 * u
  const ratio = img ? img.height / Math.max(img.width, img.height) : 1
  const ratioW = img ? img.width / Math.max(img.width, img.height) : 1
  const wideCode = 24 * u
  const full = wide ? Math.min(bottom - m - (code ? wideCode / 6 + 3 * u : 0), inner * 0.54) : Math.min(inner, 92 * u)
  const at = (s: number) => (wide
    ? { x: m + s * ratioW + 6 * u, y: m, w: inner - s * ratioW - 6 * u }
    : { x: m, y: m + s * ratio + 5 * u, w: inner })
  const s = coverSize(full, full * 0.61, want, (v) => { const p = at(v); return block(p.x, p.y, p.w, false) })
  // Wird das Cover für die Songs kleiner, bleibt es mittig.
  b.cover(img, wide ? m : (W - s * (img ? ratioW : 1)) / 2, m, s)
  if (code && wide) b.code(code, m, bottom, wideCode)
  const p = at(s)
  block(p.x, p.y, p.w, true)
  return { width: W, height: H, items: b.items }
}
