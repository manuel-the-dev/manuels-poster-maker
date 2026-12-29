import { backdropOf, groundPaper } from './backdrop'
import type { AlbumDoc, ImageAsset } from './types'

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const mix = (a: string, b: string, t: number) => {
  const p = rgb(a), q = rgb(b)
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

export interface Colors { paper: string; ink: string; muted: string; blank: string; merged: boolean }

const WHITE = new Set<AlbumDoc['template']>(['schnitt', 'galerie'])
/** Diese Vorlagen stehen auf einer kräftigen Farbe aus dem Cover. */
const TINT = new Set<AlbumDoc['template']>(['platte', 'sofort'])
function tint(palette: string[]) {
  const score = (h: string) => { const v = rgb(h), a = Math.max(...v), s = a ? (a - Math.min(...v)) / a : 0; return a < 70 ? 0 : s * Math.min(1, a / 170) }
  const best = [...palette].filter((p) => /^#[0-9a-f]{6}$/i.test(p)).sort((a, b) => score(b) - score(a))[0]
  return best && score(best) > 0.22 ? best : '#dedbd2'
}

/** Automatisch: Bei einfarbigem Rand geht das Cover nahtlos ins Papier über, sonst Schwarz. */
export function colorsFor(doc: AlbumDoc, cover: ImageAsset | null): Colors {
  const { kind, dark } = backdropOf(doc, cover)
  const plain = kind === 'farbe'
  const edge = plain ? cover?.edge ?? null : null
  const paper = plain ? doc.paper ?? (WHITE.has(doc.template) ? '#ffffff' : TINT.has(doc.template) ? tint(doc.palette) : edge ?? '#000000') : groundPaper(kind, dark, doc.paper)
  const ink = contrast(paper, '#ffffff') > contrast(paper, '#0a0a0a') ? '#ffffff' : '#0a0a0a'
  // So zurückhaltend wie möglich, aber immer mit lesbarem Kontrast.
  let muted = ink
  // Auf bewegtem Grund bleibt alles nah an voller Stärke.
  for (const t of plain ? [0.42, 0.3, 0.2, 0.1] : [0.16, 0.1]) if (contrast(mix(ink, paper, t), paper) >= Math.min(4.5, contrast(ink, paper))) { muted = mix(ink, paper, t); break }
  return { paper, ink, muted, blank: mix(paper, ink, 0.12), merged: !!edge && edge === paper }
}
