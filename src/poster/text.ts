import { measure, titleScale } from './fonts'
import type { FontKey } from './types'

export interface Style { font: FontKey; tracking?: number; tnum?: boolean }

const width = (s: string, st: Style, size: number) => measure(s, st.font, size, st.tracking ?? 0, st.tnum ?? false)

/** Bricht Text um, ohne je etwas abzuschneiden. Zu lange Wörter werden notfalls getrennt. */
export function wrap(text: string, st: Style, size: number, max: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (width(next, st, size) <= max) { line = next; continue }
      if (line) out.push(line)
      line = ''
      for (const ch of word) {
        if (line && width(line + ch, st, size) > max) { out.push(line); line = '' }
        line += ch
      }
    }
    out.push(line)
  }
  return out
}

const splitsWord = (text: string, st: Style, size: number, max: number) =>
  text.split(/\s+/).some((w) => width(w, st, size) > max)

/** Größte Schriftgröße, bei der der Text in Breite, Höhe und Zeilenzahl passt; Zeilen ausgewogen. */
export function fitText(text: string, st: Style, o: { max: number; width: number; height?: number; lines: number; lead: number }) {
  const ok = (s: number) => {
    const l = wrap(text, st, s, o.width)
    return l.length <= o.lines && !splitsWord(text, st, s, o.width) && (o.height === undefined || l.length * s * o.lead <= o.height)
  }
  const size = largest(ok, o.max)
  const count = wrap(text, st, size, o.width).length
  let lo = o.width * 0.4, hi = o.width
  if (count > 1) {
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2
      if (wrap(text, st, size, mid).length <= count && !splitsWord(text, st, size, mid)) hi = mid
      else lo = mid
    }
  }
  return { size, lines: wrap(text, st, size, hi) }
}

/** Größte Titelgröße nach Vorlage und Einstellung: kleiner immer, größer nur, soweit Platz ist. */
export function largestTitle(ok: (s: number) => boolean, max: number) {
  const k = titleScale()
  return largest(ok, max * Math.max(1, k)) * Math.min(1, k)
}

/** Wie fitText, aber mit der eingestellten Titelgröße */
export function fitTitle(text: string, st: Style, o: Parameters<typeof fitText>[2]) {
  const k = titleScale(), f = fitText(text, st, { ...o, max: o.max * Math.max(1, k) })
  return k < 1 ? { ...f, size: f.size * k } : f
}

/**
 * Größtes Cover, bei dem die Songs die gewünschte Größe erreichen. Klappt das nie,
 * schrumpft es nur so weit, wie die Schrift davon auch wirklich etwas hat.
 */
export function coverSize(full: number, min: number, want: number, songSize: (cover: number) => number) {
  const steps = Array.from({ length: 26 }, (_, i) => full - ((full - min) * i) / 25)
  let best = 0
  const sizes: number[] = []
  for (const s of steps) {
    const v = songSize(s)
    if (v >= want) return s
    sizes.push(v)
    best = Math.max(best, v)
  }
  return steps[sizes.findIndex((v) => v >= best * 0.94)]
}

export function largest(ok: (s: number) => boolean, max: number) {
  if (ok(max)) return max
  let lo = 0, hi = max
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2
    if (ok(mid)) lo = mid
    else hi = mid
  }
  return lo
}
