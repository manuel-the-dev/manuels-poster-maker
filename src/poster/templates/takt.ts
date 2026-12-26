import { autoCount, autoTotal, parseLength } from '../../lib/time'
import { builder } from '../builder'
import { colorsFor, contrast } from '../color'
import { capHeight, measure, titleDrop, titleTop, signRoom } from '../fonts'
import { fitText, largest, largestTitle, wrap, type Style } from '../text'
import type { AlbumDoc, ImageAsset, Scene } from '../types'

const HEAD: Style = { font: 'head', tracking: -0.028 }
const BODY: Style = { font: 'regular' }

/**
 * Vorlage „Takt“: Das Album als Rhythmus. Jeder Song bekommt einen Balken,
 * dessen Länge seiner Spielzeit entspricht, in den Farben des Covers.
 */
export function takt(doc: AlbumDoc, W: number, H: number, img: ImageAsset | null): Scene {
  const c = colorsFor(doc, img)
  const b = builder(W, H, c)
  const { u } = b
  const wide = W > H * 1.12
  const m = 6.5 * u, right = W - m, bottom = H - m - signRoom() * u
  const songs = doc.tracks.filter((s) => s.title.trim())
  const code = doc.spotify.show ? doc.spotify.path : null
  const own = doc.customText.trim()
  const info = [doc.year, doc.countText ?? autoCount(doc), doc.totalText ?? autoTotal(doc)].map((s) => s.trim()).filter(Boolean)

  // Kopf: Cover links, rechts daneben (quer: darunter) Titel, Künstler und Angaben
  const rw = img ? img.width / Math.max(img.width, img.height) : 1
  const rh = img ? img.height / Math.max(img.width, img.height) : 1
  const box = 41 * u
  b.cover(img, m, m, box)
  const cw = box * rw, ch = box * rh
  const hx = wide ? m : m + cw + 4 * u
  const hw = wide ? box : right - hx
  let y = wide ? m + ch + 4.5 * u : m
  const headEnd = wide ? bottom : m + Math.max(ch, 30 * u)

  const codeW = code ? Math.min(17 * u, hw) : 0
  let foot = headEnd
  if (code) {
    b.code(code, hx, foot, codeW)
    foot -= codeW / 6 + 2.6 * u
  }
  if (info.length) {
    const st: Style = { font: 'medium', tnum: true }
    const f = fitText(info.join('\n'), st, { max: 1.95 * u, width: hw, lines: 3, lead: 1.42 })
    info.forEach((_, i) => b.text('info', f.lines[i], hx, foot - (info.length - 1 - i) * f.size * 1.42, f.size, 'medium', c.ink, { tnum: true }))
    foot -= f.size * (0.75 + (info.length - 1) * 1.42) + 3 * u
  }
  const title = doc.title.trim(), artist = doc.artist.trim()
  const cap = titleTop(title || artist)
  // Titel und Künstler teilen sich eine Größe und müssen gemeinsam über die Angaben passen.
  const size = largestTitle((s) => {
    if (!s) return false
    let n = 0
    for (const t of [title, artist]) {
      if (!t) continue
      if (t.split(/\s+/).some((w) => measure(w, 'head', s, HEAD.tracking) > hw)) return false
      n += wrap(t, HEAD, s, hw).length
    }
    return (cap + (n - 1) * 1.05 + 0.24 + titleDrop(artist || title, 0.24)) * s <= foot - y
  }, 6.8 * u)
  let first = true
  for (const [role, t, fill] of [['titel', title, c.ink], ['künstler', artist, c.muted]] as const) {
    if (!t) continue
    for (const l of wrap(t, HEAD, size, hw)) {
      y += first ? cap * size : 1.05 * size
      first = false
      b.text(role, l, hx, y, size, 'head', fill, { tracking: HEAD.tracking })
    }
  }

  // Balkenliste über die ganze Breite (quer: rechts vom Kopf)
  const x = wide ? m + box + 7 * u : m
  const w = right - x
  const top = wide ? m : headEnd + 6 * u
  let end = bottom
  if (own) {
    const f = fitText(own, BODY, { max: 1.6 * u, width: w, height: 7 * u, lines: 40, lead: 1.4 })
    const lines = wrap(own, BODY, f.size, w)
    const h = ((lines.length - 1) * 1.4 + 0.96) * f.size
    lines.forEach((l, i) => l && b.text('eigen', l, x, end - h + f.size * (0.72 + i * 1.4), f.size, 'regular', c.ink))
    end -= h + 3.5 * u
  }
  const n = songs.length
  if (n) {
    // Zeilen füllen die Höhe; bei wenigen Songs werden Balken kräftiger, aber nicht klobig.
    const row = Math.min((end - top) / (n - 0.25), 6.4 * u)
    const numW = (s: number) => measure('0'.repeat(String(n).length), 'regular', s, 0, true) + s * 0.9
    const timeW = (s: number) => Math.max(0, ...songs.map((t) => measure(t.length, 'regular', s, 0, true)))
    const fits = (s: number, tw: number) => s > 0 && songs.every((t) => {
      const l = wrap(t.title, BODY, s, tw - numW(s))
      return l.length <= 3 && (l.length - 1) * s * 1.15 + s <= row * 0.97
    }) && w - tw - timeW(s) > 12 * u
    // Titelspalte so schmal wie möglich, aber breit genug für lesbare Schrift
    // Im Hochformat beginnen die Balken auf der Achse des Titels.
    const start = wide ? w * 0.4 : hx - x - 2 * u
    let tw = start, s = 0
    for (const more of [0, 0.06, 0.12, 0.18]) {
      const cand = start + more * w
      const v = largest((q) => fits(q, cand), 2.05 * u)
      if (v > s * 1.06) { s = v; tw = cand }
      if (s >= 1.75 * u) break
    }
    const sec = songs.map((t) => parseLength(t.length) ?? 0)
    const longest = Math.max(...sec, 1)
    const bx = x + tw + 2 * u
    const bw = right - timeW(s) - 2 * u - bx
    const colors = doc.showPalette ? doc.palette.filter((p) => contrast(p, c.paper) >= 1.9) : []
    const bar = Math.min(row * 0.56, 3.2 * u)
    const h = capHeight('regular')
    songs.forEach((t, i) => {
      const cy = top + bar / 2 + i * row
      const lines = wrap(t.title, BODY, s, tw - numW(s))
      const base = cy + (h * s) / 2 - ((lines.length - 1) * s * 1.15) / 2
      const yy = cy + (h * s) / 2
      const num = String(i + 1)
      b.text('nr', num, x, lines.length > 1 ? base : yy, s, 'regular', c.muted, { tnum: true })
      lines.forEach((l, j) => b.text('song', l, x + numW(s), base + j * s * 1.15, s, 'regular', c.ink))
      if (sec[i]) b.items.push({ kind: 'rect', x: bx, y: cy - bar / 2, w: Math.max(0.4 * u, (bw * sec[i]) / longest), h: bar, fill: colors.length ? colors[i % colors.length] : c.ink })
      if (t.length) b.text('zeit', t.length, right, yy, s, 'regular', c.muted, { tnum: true, right: true })
    })
  }
  return { width: W, height: H, items: b.items }
}
