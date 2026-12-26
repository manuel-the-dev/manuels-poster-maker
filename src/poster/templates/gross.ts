import { autoCount, autoTotal } from '../../lib/time'
import { builder } from '../builder'
import { colorsFor } from '../color'
import { artistFont, artistScale, capHeight, inkTop, titleCaps, titleDrop, titleLead, titleTop, signRoom } from '../fonts'
import { layoutSongs } from '../songs'
import { fitText, largest, largestTitle, wrap, type Style } from '../text'
import type { AlbumDoc, ImageAsset, Scene } from '../types'

const HEAD: Style = { font: 'display', tracking: -0.012 }
/** Enger Zeilenabstand; Umlautpunkte und Akzente bekommen genau die Luft, die sie brauchen. */
const lead = (line: string) => Math.max(0.84, inkTop(line, 'display') + 0.1 + titleLead())

/**
 * Vorlage „Groß“: Der Titel ist das Bild. Schmale, fette Versalien füllen die Breite,
 * ein kleines Cover und die Songliste stehen darunter auf dem unteren Rand.
 */
export function gross(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const c = colorsFor(doc, img)
  const b = builder(W, H, c)
  const { u } = b
  const wide = W > H * 1.12
  const m = 6.5 * u, bottom = H - m - signRoom() * u, inner = W - 2 * m
  const gap = 2.4 * u, col = (inner - 11 * gap) / 12

  const songs = doc.tracks.filter((s) => s.title.trim())
  const code = doc.spotify.show ? doc.spotify.path : null
  const chips = doc.showPalette ? doc.palette : []

  // Randspalte (4 von 12 Spalten, quer 3): Cover, Künstler, Angaben, Farben, Code
  const side = wide ? 3 * col + 2 * gap : 4 * col + 3 * gap
  const rw = img ? img.width / Math.max(img.width, img.height) : 1
  const rh = img ? img.height / Math.max(img.width, img.height) : 1
  const info = [doc.year, doc.countText ?? autoCount(doc), doc.totalText ?? autoTotal(doc)].map((s) => s.trim()).filter(Boolean)
  const own = doc.customText.trim()

  /** Randspalte ab Höhe y; gibt ihre Unterkante zurück. */
  const column = (x: number, y0: number, draw: boolean, k = 1) => {
    const box = side * (wide ? 0.85 : 0.93) * k
    if (draw) b.cover(img, x, y0, box)
    let y = y0 + box * rh
    const w = side
    const put = (role: string, text: string, st: Style, max: number, before: number, lead: number, lines: number, height?: number) => {
      const f = fitText(text, st, { max: max * k, width: w, lines, lead, height })
      const ls = role === 'eigen' ? wrap(text, st, f.size, w) : f.lines
      const h = capHeight(st.font)
      y += before * k
      ls.forEach((l, i) => {
        y += i ? f.size * lead : f.size * (st.font === 'head' ? titleTop(l) : h)
        if (draw && l) b.text(role, l, x, y, f.size, st.font, c.ink, { tracking: st.tracking, tnum: st.tnum })
      })
    }
    if (doc.artist.trim()) put('künstler', doc.artist.trim(), { font: artistFont('bold'), tracking: -0.02 }, 3.2 * u * artistScale(), 3.4 * u, 1.1, 3)
    if (info.length) put('info', info.join('\n'), { font: 'medium', tnum: true }, 1.9 * u, 2.4 * u, 1.42, 3)
    if (own) put('eigen', own, { font: 'regular' }, 1.6 * u, 2.6 * u, 1.4, 60, 12 * u * k)
    if (chips.length) {
      const chip = 2.4 * u * k
      y += 2.8 * u * k + chip
      if (draw) b.chips(chips, x, y - chip, chip, 0.6 * u * k)
    }
    if (code) {
      const cw = Math.min(17 * u, w)
      y += 3 * u * k + cw / 6
      if (draw) b.code(code, x, y, cw)
    }
    return { bottom: y, coverW: box * rw }
  }

  const listX = m + side + gap, listW = W - m - listX
  const list = (y: number, h: number) =>
    layoutSongs(songs, { x: listX, y, w: listW, h }, { max: 2.05 * u, gutter: 4 * u, maxCols: wide ? 3 : 2, ink: c.ink, muted: c.muted })

  // Der untere Block nimmt sich, was er zum Lesen braucht; der Titel füllt den Rest.
  const avail = bottom - m
  const reserve = 6 * u
  const maxTitle = Math.min(avail * (wide ? 0.42 : 0.44), 58 * u)
  const colFull = column(m, 0, false).bottom
  // Erst eine Höhe suchen, in der die Songs lesbar sind.
  let blockH = Math.min(colFull, avail - reserve - maxTitle * 0.55)
  while (songs.length && blockH < avail * 0.74 && list(0, blockH).size < 1.62 * u) blockH += u
  const k = largest((v) => column(m, 0, false, v).bottom <= blockH, 1)

  const text = titleCaps(doc.title.trim())
  if (text) {
    const room = Math.min(maxTitle, avail - blockH - reserve)
    // Umlaute und Akzente der ersten Zeile ragen über die Versalhöhe hinaus und zählen mit.
    const ascent = (l: string) => inkTop(l, 'display')
    const size = largestTitle((s) => {
      if (!s) return false
      const lines = wrap(text, HEAD, s, inner)
      const broken = text.split(/\s+/).some((w) => wrap(w, HEAD, s, inner).length > 1)
      return !broken && (ascent(lines[0]) + lines.slice(1).reduce((a, l) => a + lead(l), 0) + titleDrop(lines[lines.length - 1], 0)) * s <= room
    }, 60 * u)
    const lines = fitText(text, HEAD, { max: size, width: inner, lines: wrap(text, HEAD, size, inner).length, lead: 0.84 }).lines
    let y = m + ascent(lines[0]) * size
    lines.forEach((l, i) => { if (i) y += lead(l) * size; b.text('titel', l, m, y, size, 'display', c.ink, { tracking: HEAD.tracking }) })
  }

  const top = bottom - blockH
  const l = list(top, blockH)
  // Kurze Alben: Block auf den unteren Rand setzen, der Weißraum bleibt unter dem Titel.
  const need = Math.max(column(m, 0, false, k).bottom, l.bottom - top)
  const y = bottom - need
  column(m, y, true, k)
  b.items.push(...list(y, need + 0.001 * u).items)
  return { width: W, height: H, items: b.items }
}
