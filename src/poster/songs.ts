import { measure, songFont, songScale } from './fonts'
import { largest, wrap, type Style } from './text'
import type { FontKey, SceneItem, Track } from './types'

const LEAD = 1.5 // Abstand von Song zu Song
const WRAP_LEAD = 1.2 // Abstand innerhalb eines umbrochenen Titels

interface Box { x: number; y: number; w: number; h: number }
interface Opt {
  max: number; gutter: number; maxCols: number; ink: string; muted: string
  font?: FontKey
  caps?: boolean
  /** Punktlinie zwischen Titel und Länge, wie auf Tourplakaten */
  leader?: boolean
}

/**
 * Setzt die Songliste in eine Fläche: wählt Spaltenzahl und Schriftgröße so,
 * dass alles lesbar ist und garantiert hineinpasst.
 */
export function layoutSongs(tracks: Track[], box: Box, opt: Opt): { items: SceneItem[]; size: number; bottom: number } {
  const o = { ...opt, font: songFont() ?? opt.font, max: opt.max * songScale() }
  const n = tracks.length
  const font = o.font ?? 'regular', TITLE: Style = { font }
  const say = (t: string) => (o.caps ? t.toLocaleUpperCase('de') : t)
  if (!n || box.h <= 0) return { items: [], size: n ? 0 : o.max, bottom: box.y }

  // Breiten wachsen mit der Schriftgröße, deshalb genügt einmal messen bei Größe 1.
  const num1 = measure('0'.repeat(String(n).length), font, 1, 0, true) + 0.9
  const time1 = Math.max(0, ...tracks.map((t) => (t.length ? measure(t.length, font, 1, 0, true) : 0)))
  const titles = tracks.map((t) => say(t.title)), full = titles.map((t) => measure(t, font, 1))
  const longest = Math.max(0, ...titles.flatMap((t) => t.split(/\s+/).map((w) => measure(w, font, 1))))
  const plan = (cols: number, s: number) => {
    const cw = (box.w - (cols - 1) * o.gutter) / cols
    const numW = num1 * s, timeW = time1 * s
    const titleW = cw - numW - (timeW ? timeW + s * 1.2 : 0)
    if (titleW < s * 4) return null
    const lines = titles.map((t, i) => (full[i] * s <= titleW && !t.includes('\n') ? [t] : wrap(t, TITLE, s, titleW)))
    const heights = lines.map((l) => s * (LEAD + (l.length - 1) * WRAP_LEAD))
    const per = Math.ceil(n / cols)
    const colH = Array.from({ length: cols }, (_, c) => heights.slice(c * per, (c + 1) * per).reduce((a, b) => a + b, 0))
    const wrapped = lines.filter((l) => l.length > 1).length
    return { cw, numW, lines, heights, per, height: Math.max(...colH) - s * (LEAD - 1), wrapped, split: longest * s > titleW }
  }

  let best = { cols: 1, size: 0, score: 0 }
  for (let cols = 1; cols <= Math.min(o.maxCols, n); cols++) {
    const fits = (whole: boolean) => largest((s) => { const p = s > 0 ? plan(cols, s) : null; return !!p && p.height <= box.h && !(whole && p.split) }, o.max)
    const free = fits(false)
    if (!free) continue
    // Lieber etwas kleiner setzen als ein Wort zerreißen, solange es gut lesbar bleibt
    const kept = plan(cols, free)!.split ? fits(true) : free, size = kept >= Math.max(free * 0.7, o.max * 0.62) ? kept : free
    // Umbrüche und zusätzliche Spalten nur in Kauf nehmen, wenn die Schrift deutlich größer wird.
    const score = size * (1 - 0.3 * (plan(cols, size)!.wrapped / n)) * (1 - 0.09 * (cols - 1))
    if (score > best.score) best = { cols, size, score }
  }

  const s = best.size
  const p = plan(best.cols, s)!
  const items: SceneItem[] = []
  const base = { font, size: s, tracking: 0 }
  tracks.forEach((t, i) => {
    const c = Math.floor(i / p.per)
    const x = box.x + c * (p.cw + o.gutter)
    const y = box.y + s * 0.78 + p.heights.slice(c * p.per, i).reduce((a, b) => a + b, 0)
    const num = String(i + 1)
    items.push({ kind: 'text', role: 'nr', ...base, x, y, w: measure(num, font, s, 0, true), text: num, tnum: true, fill: o.muted })
    p.lines[i].forEach((l, k) =>
      items.push({ kind: 'text', role: 'song', ...base, x: x + p.numW, y: y + k * s * WRAP_LEAD, w: measure(l, font, s), text: l, tnum: false, fill: o.ink }))
    if (o.leader) {
      const last = p.lines[i][p.lines[i].length - 1], from = x + p.numW + measure(last, font, s) + s * 0.4
      const to = x + p.cw - (t.length ? measure(t.length, font, s, 0, true) + s * 0.4 : 0), dot = measure('..', font, s) - measure('.', font, s)
      const k = Math.floor((to - from) / dot)
      if (k > 2) { const text = '.'.repeat(k), w = measure(text, font, s); items.push({ kind: 'text', role: 'punkte', ...base, x: to - w, y: y + (p.lines[i].length - 1) * s * WRAP_LEAD, w, text, tnum: false, fill: o.muted }) }
    }
    if (t.length) {
      const w = measure(t.length, font, s, 0, true)
      items.push({ kind: 'text', role: 'zeit', ...base, x: x + p.cw - w, y, w, text: t.length, tnum: true, fill: o.muted })
    }
  })
  return { items, size: s, bottom: box.y + p.height }
}
