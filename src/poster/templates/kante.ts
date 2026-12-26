import { autoCount, autoTotal } from '../../lib/time'
import { builder } from '../builder'
import { colorsFor } from '../color'
import { capHeight, measure, titleDrop, titleTop, signRoom } from '../fonts'
import { layoutSongs } from '../songs'
import { coverSize, fitText, fitTitle, largest, wrap, type Style } from '../text'
import type { AlbumDoc, ImageAsset, Scene } from '../types'

const HEAD: Style = { font: 'head', tracking: -0.028 }
const BODY: Style = { font: 'regular' }

/**
 * Vorlage „Kante“: Das Cover läuft oben rechts randlos aus dem Papier.
 * Der Titel steht senkrecht am linken Rand, alles Weitere hängt an der linken Coverkante.
 */
export function kante(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const c = colorsFor(doc, img)
  const b = builder(W, H, c)
  const { u } = b
  const wide = W > H * 1.12
  const m = 6.5 * u, bottom = H - m - signRoom() * u

  // Senkrechter Titel, von unten nach oben zu lesen
  const title = doc.title.trim()
  const head = title ? fitTitle(title, HEAD, { max: 10.5 * u, width: bottom - m, lines: 1, lead: 1 }) : null
  // Sehr lange Titel lieber zweizeilig als winzig
  const t = head && head.size < 5 * u ? fitTitle(title, HEAD, { max: 5.4 * u, width: bottom - m, lines: 2, lead: 1.05 }) : head
  const cap = t ? titleTop(t.lines[0]) : capHeight('head')
  const strip = t ? t.size * (cap + (t.lines.length - 1) * 1.05) : 0
  t?.lines.forEach((l, i) => b.text('titel', l, m + t.size * (cap + i * 1.05), bottom, t.size, 'head', c.ink, { tracking: HEAD.tracking, up: true }))
  // Unterlängen (g, p, y) brauchen Luft bis zum Cover.
  const axis = m + strip + (strip ? 4.6 * u + (t ? titleDrop(t.lines[t.lines.length - 1], 0.25) * t.size : 0) : 0)

  const songs = doc.tracks.filter((s) => s.title.trim())
  const chips = doc.showPalette ? doc.palette : []
  const code = doc.spotify.show ? doc.spotify.path : null
  const artist = doc.artist.trim(), own = doc.customText.trim()
  const info = [doc.year, doc.countText ?? autoCount(doc), doc.totalText ?? autoTotal(doc)].map((s) => s.trim()).filter(Boolean)
  const chip = 2.4 * u, chipGap = 0.6 * u
  const chipsW = chips.length ? chips.length * (chip + chipGap) - chipGap : 0

  const block = (x: number, top: number, w: number, draw: boolean) => {
    let y = top
    if (artist || chips.length) {
      const stack = wide || w < 45 * u
      const a = artist ? fitTitle(artist, HEAD, { max: 4.4 * u, width: w - (chipsW && !stack ? chipsW + 3 * u : 0), lines: 2, lead: 1.08 }) : null
      a?.lines.forEach((l, i) => {
        y += i ? a.size * 1.08 : Math.max(4.4 * u * capHeight('head'), a.size * titleTop(l))
        if (draw) b.text('künstler', l, x, y, a.size, 'head', c.ink, { tracking: HEAD.tracking })
      })
      if (chips.length) {
        if (stack || !a) y += (a ? 2.4 * u : 0) + chip
        if (draw) b.chips(chips, stack ? x : x + w - chipsW, y - chip, chip, chipGap)
      }
      y += 3.6 * u + (a ? titleDrop(a.lines[a.lines.length - 1]) * a.size : 0)
    }

    // Fußzeile: Angaben links, Spotify-Code rechts
    let end = bottom
    const codeW = code ? Math.min(17 * u, w) : 0
    const beside = codeW > 0 && w - codeW > 28 * u
    if (code) {
      if (draw) b.code(code, beside ? x + w - codeW : x, bottom, codeW)
      if (!beside) end -= codeW / 6 + 2.6 * u
    }
    if (info.length) {
      const st: Style = { font: 'medium', tnum: true }
      // Eine Zeile mit festen Abständen; eigene Zeilen, wenn es dafür zu schmal wird
      const room = beside ? w - codeW - 3 * u : w
      const width = (s: number) => info.reduce((a, t) => a + measure(t, 'medium', s, 0, true), 0) + (info.length - 1) * 1.8 * s
      const one = largest((s) => width(s) <= room, 1.8 * u)
      const stacked = one < 1.5 * u
      const fs = stacked ? fitText(info.join('\n'), st, { max: 1.8 * u, width: room, lines: info.length, lead: 1.4 }).size : one
      let ix = x
      info.forEach((t, i) => {
        if (draw) b.text('info', t, ix, stacked ? end - (info.length - 1 - i) * fs * 1.4 : end, fs, 'medium', c.ink, { tnum: true })
        if (!stacked) ix += measure(t, 'medium', fs, 0, true) + 1.8 * fs
      })
      end -= fs * (0.75 + (stacked ? info.length - 1 : 0) * 1.4) + 2.6 * u
    }
    if (beside) end = Math.min(end, bottom - codeW / 6 - 2.6 * u)
    if (own) {
      const f = fitText(own, BODY, { max: 1.6 * u, width: w, height: 7 * u, lines: 40, lead: 1.4 })
      const lines = wrap(own, BODY, f.size, w)
      const h = ((lines.length - 1) * 1.4 + 0.96) * f.size
      if (draw) lines.forEach((l, i) => l && b.text('eigen', l, x, end - h + f.size * (0.72 + i * 1.4), f.size, 'regular', c.ink))
      end -= h + 2.6 * u
    }
    const list = layoutSongs(songs, { x, y, w, h: end - y }, { max: 2 * u, gutter: 4 * u, maxCols: wide ? 2 : 3, ink: c.ink, muted: c.muted })
    if (draw) b.items.push(...list.items)
    return songs.length ? list.size : Infinity
  }

  const rw = img ? img.width / Math.max(img.width, img.height) : 1
  const rh = img ? img.height / Math.max(img.width, img.height) : 1
  const full = wide ? Math.min(H, W - axis - 36 * u) : W - axis
  // Quer: Text zwischen Titel und Cover. Hoch: Text unter dem Cover, bis zum rechten Rand.
  const at = (s: number) => (wide
    ? { x: axis, y: m, w: W - s * rw - axis - 5 * u }
    : { x: axis, y: s * rh + 5.5 * u, w: W - m - axis })
  const s = coverSize(full, full * 0.5, 1.5 * u, (v) => { const p = at(v); return block(p.x, p.y, p.w, false) })
  b.cover(img, W - s * rw, 0, s)
  const p = at(s)
  block(p.x, p.y, p.w, true)
  return { width: W, height: H, items: b.items }
}
