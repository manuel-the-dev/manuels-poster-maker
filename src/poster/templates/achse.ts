import { autoCount, autoTotal } from '../../lib/time'
import { builder } from '../builder'
import { colorsFor } from '../color'
import { capHeight, titleDrop, titleTop, signRoom } from '../fonts'
import { layoutSongs } from '../songs'
import { coverSize, fitText, fitTitle, largest, wrap, type Style } from '../text'
import type { AlbumDoc, ImageAsset, Scene } from '../types'

const HEAD: Style = { font: 'head', tracking: -0.028 }

/**
 * Vorlage „Achse“: 12-spaltiges Raster. Titel und Künstler stehen groß oben links,
 * Cover und Songliste hängen gemeinsam an der Achse von Spalte 4.
 */
export function achse(doc: AlbumDoc, W: number, H: number, cover: ImageAsset | null): Scene {
  const c0 = colorsFor(doc, cover)
  const { ink: INK, muted: MUTED } = c0
  const b = builder(W, H, c0)
  const { items, u, text } = b
  const wide = W > H * 0.9
  const m = 6.5 * u
  const inner = W - 2 * m
  const bottom = H - m - signRoom() * u
  const gap = 2.4 * u

  // Kopf: Titel und Künstler in gleicher Größe, nur durch den Ton getrennt.
  const title = doc.title.trim(), artist = doc.artist.trim()
  const lead = 1.04
  const headW = inner
  const headMax = 9.2 * u
  let size = Infinity
  for (const [t, lines] of [[title, 2], [artist, 1]] as const) {
    if (t) size = Math.min(size, fitTitle(t, HEAD, { max: headMax, width: headW, lines, lead }).size)
  }
  let y = m
  let first = true
  for (const [role, t, fill] of [['titel', title, INK], ['künstler', artist, MUTED]] as const) {
    if (!t) continue
    for (const line of fitText(t, HEAD, { max: size, width: headW, lines: 2, lead }).lines) {
      y += (first ? titleTop(line) : lead) * size
      first = false
      text(role, line, m, y, size, 'head', fill, { tracking: HEAD.tracking })
    }
  }
  const top = first ? m : y + 6.5 * u + titleDrop(artist || title) * size

  // Raster
  const col = (inner - 11 * gap) / 12
  const side = wide ? 17 * u : 3 * col + 2 * gap
  const axis = m + side + gap

  // Cover und Songs teilen sich den Platz; das Cover weicht erst, wenn Songs unlesbar klein würden.
  const songs = doc.tracks.filter((t) => t.title.trim())
  const opt = { max: 2.05 * u, gutter: 3.6 * u, ink: INK, muted: MUTED }
  const full = wide ? Math.min(bottom - top, (W - m - axis) * 0.62) : W - m - axis
  const place = (c: number) => {
    const box = wide
      ? { x: axis + c + 4 * u, y: top, w: W - m - axis - c - 4 * u, h: bottom - top }
      : { x: axis, y: top + c + 4 * u, w: W - m - axis, h: bottom - top - c - 4 * u }
    return layoutSongs(songs, box, { ...opt, maxCols: wide ? 2 : 3 })
  }
  let c = songs.length ? coverSize(full, full * 0.5, 1.2 * u, (v) => place(v).size) : full
  if (!songs.length) c = Math.min(full, bottom - top)
  const list = place(c)

  b.cover(cover, axis, top, c)
  items.push(...list.items)

  // Randspalte: Angaben an der Oberkante des Covers, Farbfelder an seiner Unterkante.
  const info = [doc.year, doc.countText ?? autoCount(doc), doc.totalText ?? autoTotal(doc)].map((s) => s.trim()).filter(Boolean)
  const is = Math.min(2.05 * u, ...info.map((t) => fitText(t, { font: 'medium', tnum: true }, { max: 2.05 * u, width: side, lines: 1, lead: 1.45 }).size))
  info.forEach((t, i) => text('info', t, m, top + capHeight('medium') * is + i * is * 1.45, is, 'medium', INK, { tnum: true }))
  let sideBottom = top + info.length * is * 1.45

  const chips = doc.showPalette ? doc.palette : []
  const chip = 2.6 * u
  b.chips(chips, m, top + c - chip, chip, 0.7 * u)

  // Spotify-Code am Fuß der Randspalte, im Querformat über den Farbfeldern.
  const code = doc.spotify.show ? doc.spotify.path : null
  const chipSpace = chips.length ? chip + 3 * u : 0
  const codeSpace = code ? side / 6 + 3 * u : 0
  if (code) b.code(code, m, wide ? top + c - chipSpace : bottom, side)

  // Eigener Text: neben der Songliste, im Querformat zwischen Angaben und Farbfeldern.
  const own = doc.customText.trim()
  if (own) {
    const st: Style = { font: 'regular' }
    if (!wide) sideBottom = top + c + 4 * u
    else sideBottom += 3 * u
    const h = (wide ? top + c - chipSpace : bottom) - codeSpace - sideBottom
    const fits = (s: number) => wrap(own, st, s, side).length * s * 1.4 <= h
    const s = largest(fits, 1.7 * u)
    wrap(own, st, s, side).forEach((l, i) => l && text('eigen', l, m, sideBottom + s * 0.78 + i * s * 1.4, s, 'regular', INK))
  }
  return { width: W, height: H, items }
}
