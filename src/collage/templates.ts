import { extraItem } from './extras'
import { builder } from '../poster/builder'
import { contrast } from '../poster/color'
import { capHeight, inkTop, measure } from '../poster/fonts'
import { titled } from '../poster/titled'
import { fitText, fitTitle, largest, largestTitle, wrap, type Style } from '../poster/text'
import { titleCaps, titleDrop, titleLead, titleTop, signRoom } from '../poster/fonts'
import { groundOf, groundPaper, quietZones, type Ground } from '../poster/backdrop'
import type { AlbumDoc, BackdropKind, ImageAsset, Scene, SceneItem, TitleFont } from '../poster/types'
import { aspect, castOrder, compose, type Area } from './compose'
import { rng } from './noise'
import { shapeOf } from './silhouette'
import { plainLook } from './types'
import type { Collage, CollageKey, Look, Patch, PlacedFigure } from './types'

const plain = plainLook

export const LOOKS: Record<CollageKey, Look> = {
  buehne: { ...plain, base: '#17191c', base2: '#000000', gradient: true, accent: '#f2f2ef', shadow: true, coarse: 14, shapes: false, contrast: 45 },
  fragment: { ...plain, accent: '#2f8a55', coarse: 10, contrast: 50, grain: 26 },
  sonne: { ...plain, base: '#ccd6de', base2: '#ccd6de', accent: '#f0432a', coarse: 10, contrast: 40 },
  reihe: { ...plain, base: '#f7f7f5', base2: '#f7f7f5', accent: '#5b7cff', tone: 'duotone', dark: '#12163f', light: '#f3f1ff', grain: 14 },
  echo: { ...plain, base: '#ebeae4', base2: '#ebeae4', accent: '#111111', paper: 65, coarse: 8, halftone: 22, grain: 0, outline: 38, outlineColor: '#ebeae4', contrast: 40 },
  plakat: { ...plain, base: '#0a0a0a', base2: '#0a0a0a', accent: '#ff3322', contrast: 50, grain: 30, shadow: true },
  kopie: { ...plain, base: '#e9e7e0', base2: '#e9e7e0', accent: '#d0190d', tone: 'kopie', contrast: 35, halftone: 12, grain: 0 },
  glut: { ...plain, base: '#f2701d', base2: '#d9480a', gradient: true, accent: '#ffffff', tone: 'duotone', dark: '#5a1602', light: '#fff3ea', contrast: 30, grain: 18, coarse: 12, glow: 35, glowColor: '#ffc59a' },
  raster: { ...plain, base: '#242323', base2: '#242323', accent: '#d2cfca', tone: 'raster', contrast: 45, halftone: 16, grain: 50, typo: false },
  schnitt: { ...plain, base: '#ffffff', base2: '#ffffff', accent: '#0a0a0a', tone: 'farbe', contrast: 0, grain: 0, slices: 38 },
  nebel: { ...plain, base: '#161616', base2: '#161616', accent: '#ffffff', tone: 'farbe', contrast: 10, grain: 12, shadow: true, coarse: 8 },
}

/** Hintergrund und Titelschrift, die eine Vorlage von sich aus mitbringt */
const GROUNDS: Partial<Record<CollageKey, BackdropKind>> = { plakat: 'grunge', kopie: 'papier', nebel: 'blur' }
const FONTS: Partial<Record<CollageKey, TitleFont>> = { plakat: 'breit', kopie: 'gotik', glut: 'breit', schnitt: 'weit', raster: 'breit' }

export function backdropKind(c: Collage): BackdropKind { return c.backdrop.kind ?? GROUNDS[c.template] ?? 'farbe' }
const isDark = (h: string) => contrast(h, '#ffffff') > contrast(h, '#0a0a0a')

export const COLLAGES: Record<CollageKey, string> = { buehne: 'Bühne', fragment: 'Fragment', sonne: 'Sonne', reihe: 'Reihe', echo: 'Echo', plakat: 'Plakat', kopie: 'Kopie', glut: 'Glut', schnitt: 'Schnitt', nebel: 'Nebel', raster: 'Raster' }

export const lookOf = (c: Collage): Look => ({ ...LOOKS[c.template], ...c.look })

const DISPLAY: Style = { font: 'display', tracking: -0.012 }
const HEAD: Style = { font: 'head', tracking: -0.028 }

const inkOn = (paper: string) => (contrast(paper, '#ffffff') > contrast(paper, '#0a0a0a') ? '#ffffff' : '#0a0a0a')

export const collageScene = (doc: AlbumDoc, W: number, H: number, info: (id: string) => ImageAsset | undefined): Scene =>
  titled(doc, FONTS[doc.collage.template] ?? null, (d) => layout(d, W, H, info))

/** Bild und Farben für unscharfe Hintergründe und Verläufe: Hauptfoto oder Albumcover */
function sourceOf(doc: AlbumDoc, info: (id: string) => ImageAsset | undefined) {
  const c = doc.collage, cover = doc.coverId ? info(doc.coverId) : undefined
  const main = c.figures.length ? info(castOrder(c, info)[0].imageId) : undefined
  return c.backdrop.source === 'cover' ? cover ?? main : main ?? cover
}

function layout(doc: AlbumDoc, W: number, H: number, info: (id: string) => ImageAsset | undefined): Scene {
  const c = doc.collage
  const look = lookOf(c)
  const source = sourceOf(doc, info)
  let kind = backdropKind(c)
  if (!source && (kind === 'blur' || kind === 'foto')) kind = 'farbe'
  let ground: Ground | undefined
  if (kind !== 'farbe') {
    const dark = c.backdrop.dark ?? isDark(look.base)
    look.base = (kind === 'grunge' || kind === 'papier') && dark === isDark(look.base) ? look.base : groundPaper(kind, dark, null)
    look.base2 = look.base
    look.gradient = false
    ground = groundOf(c.backdrop, kind, dark, source, source?.palette ?? [])
    if (contrast(look.accent, look.base) < 2) look.accent = inkOn(look.base)
    if (c.template === 'echo' && !c.look.outlineColor) look.outlineColor = look.base
  }
  const key = c.template
  const u = Math.min(W, H) / 100, m = 6.5 * u, inner = W - 2 * m, bottom = H - m - signRoom() * u
  const wide = W > H * 1.12
  const inkTopC = inkOn(look.base), inkLow = inkOn(look.gradient ? look.base2 : look.base)
  const back = builder(W, H, { paper: look.base, ink: inkTopC, muted: inkTopC, blank: look.base, merged: false })
  const front = builder(W, H, { paper: look.base, ink: inkLow, muted: inkLow, blank: look.base, merged: false })
  back.items.length = front.items.length = 0
  const patches: Patch[] = []
  const title = c.title.trim(), caps = titleCaps(title), sub = c.sub.trim(), text = c.text.trim()
  const r = rng(c.seed * 17 + 3)
  const cap = capHeight('display')
  /** Zeilenabstand der Versalien inklusive Umlautpunkten */
  const lead = (l: string) => Math.max(0.84, inkTop(l, 'display') + 0.1 + titleLead())
  const low = (l: string) => titleDrop(l, 0)

  /** Unterzeile links, eigener Text rechts, beide auf dem unteren Rand. Gibt die Oberkante zurück. */
  const footer = (ink: string, withTitle: boolean) => {
    const left = [withTitle ? title : '', sub].filter(Boolean).join('\n')
    const half = left && text ? (inner - 4 * u) / 2 : inner
    let top = bottom
    const put = (t: string, st: Style, max: number, x: number, right: boolean) => {
      if (!t) return
      const s = largest((q) => q > 0 && wrap(t, st, q, half).length * q * 1.35 <= 10 * u, max)
      const lines = wrap(t, st, s, half)
      lines.forEach((l, i) => l && front.text('fuss', l, x, bottom - (lines.length - 1 - i) * s * 1.35, s, st.font, ink, { tracking: st.tracking, right }))
      top = Math.min(top, bottom - (lines.length - 1) * s * 1.35 - s * 0.75)
    }
    put(left, { font: 'bold', tracking: -0.015 }, 2.7 * u, m, false)
    put(text, { font: 'regular' }, 1.7 * u, W - m, true)
    return top
  }

  const area: Area = { W, H, u, top: 0.16 * H, base: H, big: !look.typo || !caps }
  let floor = 0

  if (key === 'buehne') {
    let top = m + 4 * u
    if (look.typo && caps) {
      const size = largestTitle((s) => {
        const l = s > 0 ? wrap(caps, DISPLAY, s, inner) : []
        return s > 0 && l.length <= 3 && !caps.split(/\s+/).some((w) => measure(w, 'display', s, -0.012) > inner) &&
          (inkTop(l[0], 'display') + l.slice(1).reduce((a, x) => a + lead(x), 0)) * s <= H * (wide ? 0.5 : 0.36)
      }, 62 * u)
      const lines = wrap(caps, DISPLAY, size, inner)
      const lastAt = m + (inkTop(lines[0], 'display') + lines.slice(1).reduce((a, l) => a + lead(l), 0)) * size
      // Reichen die Figuren nicht bis zum Titel, rückt der Titel ihr entgegen.
      const goal = lastAt - cap * size * 0.62
      // Es zählt der höchste Kopf, sonst verdecken Personen in der zweiten Reihe den Titel.
      const placed = Object.values(compose(c, key, { ...area, top: Math.min(Math.max(m, goal), H * 0.42) }, info))
      const highest = Math.min(...placed.map((p) => p.y * H - (p.s * Math.min(W, H)) / 2))
      const drop = placed.length ? Math.min(Math.max(0, highest - goal), 0.3 * H) : 0
      let y = m + drop + inkTop(lines[0], 'display') * size
      lines.forEach((l, i) => { if (i) y += lead(l) * size; back.text('titel', l, m, y, size, 'display', look.accent, { tracking: -0.012 }) })
      // Der Kopf der Hauptfigur schiebt sich vor die letzte Zeile.
      top = Math.max(m, goal)
    }
    area.top = Math.min(top, H * 0.42)
    const f = footer(inkLow, !look.typo)
    floor = f < bottom ? Math.min(H * 0.34, (H - f) * 2.3) : H * 0.06
  }

  if (key === 'sonne') {
    let y = bottom
    const small = look.typo ? [sub, text].filter(Boolean).length : 0
    if (small) y = footer(inkLow, false) - 3.6 * u
    else if (!look.typo) y = footer(inkLow, true)
    if (look.typo && caps) {
      const size = largestTitle((s) => {
        const l = s > 0 ? wrap(caps, DISPLAY, s, inner) : []
        return s > 0 && l.length <= 2 && !caps.split(/\s+/).some((w) => measure(w, 'display', s, -0.012) > inner) &&
          (inkTop(l[0], 'display') + l.slice(1).reduce((a, x) => a + lead(x), 0)) * s <= H * (wide ? 0.24 : 0.21)
      }, 50 * u)
      const lines = wrap(caps, DISPLAY, size, inner)
      y -= low(lines[lines.length - 1]) * size
      for (let i = lines.length - 1; i >= 0; i--) {
        front.text('titel', lines[i], m, y, size, 'display', inkLow, { tracking: -0.012 })
        y -= (i ? lead(lines[i]) : inkTop(lines[i], 'display')) * size
      }
    }
    area.base = Math.min(y - 3.4 * u, H - m)
    area.top = m + (wide ? 2 : 5) * u
    if (look.shapes) {
      const d = Math.min(W * 0.86, (area.base - m) * 0.92) * (0.94 + r() * 0.1)
      // Der Kreis steht immer hinter der Hauptfigur.
      const first = castOrder(c, info)[0]
      const x = first ? compose(c, key, area, info)[first.id].x : 0.5
      const want = W * ((wide ? x : 0.5 + (x - 0.5) * 0.4) + (r() - 0.5) * 0.12)
      const cx = wide ? Math.min(Math.max(want, m + d / 2), W - m - d / 2) : want
      const cy = Math.max(m + d / 2, area.base - d * (0.6 + r() * 0.12))
      patches.push({ kind: 'kreis', x: cx - d / 2, y: cy - d / 2, w: d, h: d, color: look.accent, seed: 1 })
    }
  }

  if (key === 'reihe') {
    let y = m
    const lines: [string, string][] = [[look.typo ? title : '', inkTopC], [sub, look.accent]]
    const max = look.typo ? 10 * u : 5 * u
    const size = Math.min(...lines.filter(([t]) => t).map(([t]) => fitTitle(t, HEAD, { max, width: inner, lines: 2, lead: 1.04 }).size))
    let first = true
    for (const [t, fill] of look.typo ? lines : [[title, inkTopC] as [string, string], ...lines]) {
      if (!t) continue
      for (const l of wrap(t, HEAD, size, inner)) {
        y += (first ? titleTop(l) : 1.04) * size
        first = false
        back.text('titel', l, m, y, size, 'head', contrast(fill, look.base) < 1.6 ? inkTopC : fill, { tracking: HEAD.tracking })
      }
    }
    if (text) {
      const s = largest((q) => q > 0 && wrap(text, { font: 'regular' }, q, inner * 0.62).length * q * 1.4 <= 9 * u, 1.8 * u)
      y += first ? 0 : 3.4 * u
      wrap(text, { font: 'regular' }, s, inner * 0.62).forEach((l, i) => l && back.text('text', l, m, y + s * (0.72 + i * 1.4), s, 'regular', inkTopC))
      y += wrap(text, { font: 'regular' }, s, inner * 0.62).length * s * 1.4
    }
    const n = Math.max(3, c.figures.length)
    if (look.shapes) {
      // Farbstreifen in fünf Abstufungen, einer je Person
      const top = y + 6 * u, off = Math.floor(r() * 5)
      for (let i = 0; i < n; i++) {
        const drop = [0, 0.12, 0.05, 0.17, 0.08][(i + off) % 5] * (H - top)
        patches.push({ kind: 'flaeche', x: i ? (W * i) / n : -40, y: top + drop, w: W / n + (i === 0 || i === n - 1 ? 40 : 0), h: H - top - drop + 40, color: tint(look.accent, look.base, [0.0, 0.55, 0.3, 0.72, 0.15][(i + off) % 5]), seed: 1 })
      }
    }
    area.top = y + 9 * u
    area.base = H
  }

  if (key === 'echo') {
    const f = footer(inkLow, !look.typo)
    area.base = f < bottom ? f - 4 * u : bottom
    area.top = m + (wide ? 3 : 9) * u
    if (look.typo && caps) {
      // Der Titel wiederholt sich, bis die Fläche voll ist; eine Zeile trägt volle Farbe.
      const one = largestTitle((s) => s > 0 && measure(caps, 'display', s, -0.012) <= inner, 70 * u)
      const size = Math.min(one, ((area.base - m) * 0.44) / inkTop(caps, 'display'))
      const min = Math.max(cap * 1.1, inkTop(caps, 'display') + 0.07) * size
      const first = m + inkTop(caps, 'display') * size
      const rows = Math.max(1, Math.floor((area.base - first) / min + 1e-6) + 1)
      const pitch = rows > 1 ? (area.base - first) / (rows - 1) : 0
      const lit = Math.floor(r() * Math.min(rows, 2))
      for (let i = 0; i < rows; i++) back.text('titel', caps, m, first + i * pitch, size, 'display', i === lit ? look.accent : tint(look.accent, look.base, 0.8), { tracking: -0.012 })
    }
  }

  if (key === 'fragment') {
    if (look.shapes) {
      // Flächen aus dem Coverkosmos: zerfallende Pixel, Glitzer, dunkle Blöcke
      const g = 1 / 12
      const flip = r() < 0.5
      const X = (x: number, w: number) => (flip ? 1 - x - w : x) * W
      const blocks: [Patch['kind'], number, number, number, number, number][] = [
        ['pixel', 0, 0, 4 * g, 0.19, 0], ['flaeche', 4 * g, 0, 8 * g, 0.15, 0.86], ['glitzer', 9 * g, 0.06, 3 * g, 0.27, 0.45],
        ['pixel', 0, 0.83, 5 * g, 0.17, -0.3], ['glitzer', 2.5 * g, 0.9, 3 * g, 0.1, 0.62], ['pixel', 9.5 * g, 0.66, 2.5 * g, 0.12, 0.2],
      ]
      blocks.forEach(([kind, x, y, w, h, dark], i) => {
        const yy = Math.min(1 - h, Math.max(0, y + (y > 0 && y + h < 1 ? (r() - 0.5) * 0.08 : 0)))
        const px = i === 3 || i === 4 ? (1 - x - w) * W : i === 5 ? 0 : X(x, w), ex = 40
        const l = px <= 0.01 ? ex : 0, ri = px + w * W >= W - 0.01 ? ex : 0, t = yy <= 0.001 ? ex : 0, b = yy + h >= 0.999 ? ex : 0
        patches.push({ kind, x: px - l, y: yy * H - t, w: w * W + l + ri, h: h * H + t + b, color: dark < 0 ? tint(look.accent, '#6fd0b0', -dark) : tint(look.accent, kind === 'flaeche' ? '#1c1e1e' : '#000000', dark), seed: c.seed * 13 + i + 1 })
      })
    }
    const subFit = fitText(sub, { font: 'bold', tracking: -0.015 }, { max: 2.7 * u, width: inner, lines: 2, lead: 1.35 })
    if (caps) {
      // Wörter auf Zeilen verteilen, versetzt gesetzt: die ersten oben, die letzten unten
      const words = caps.split(/\s+/)
      const size = largestTitle((s) => s > 0 && words.every((w) => measure(w, 'display', s, -0.01) <= inner * (words.length > 1 ? 0.72 : 1)), (look.typo ? (words.length === 1 ? 34 : 15) : 7) * u)
      const rows: string[] = []
      for (const w of words) {
        const last = rows[rows.length - 1]
        if (last && measure(`${last} ${w}`, 'display', size, -0.01) <= inner * 0.72) rows[rows.length - 1] = `${last} ${w}`
        else rows.push(w)
      }
      const k = largest((q) => rows.reduce((a, l) => a + lead(l), 0) * size * q <= H * 0.4, 1)
      const s = size * k
      const above = rows.length > 1 ? Math.ceil(rows.length / 2) : 0
      const sideOf = (i: number) => (i % 2 === (c.seed % 2) ? 0.06 : 1)
      const x = (l: string, i: number) => m + (inner - measure(l, 'display', s, -0.01)) * (rows.length > 1 ? sideOf(i) : 0)
      let y = m - 0.1 * s
      rows.slice(0, above).forEach((l, i) => { y += (i ? lead(l) + 0.12 : inkTop(l, 'display') + 0.1) * s; front.text('titel', l, x(l, i), y, s, 'display', '#ffffff', { tracking: -0.01 }) })
      y = bottom - (rows.length ? low(rows[rows.length - 1]) * s : 0) - (sub ? 3.3 * u + subFit.lines.length * subFit.size * 1.35 : 0)
      for (let i = rows.length - 1; i >= above; i--) { front.text('titel', rows[i], x(rows[i], i), y, s, 'display', '#ffffff', { tracking: -0.01 }); y -= (lead(rows[i]) + 0.12) * s }
      area.base = Math.max(H * 0.5, y + 0.12 * s + 0.12 * cap * s)
    } else area.base = H * 0.96
    // Kurzer Text als überlagertes Echo, wie falsch belichteter Satz; immer auf der freien Seite
    if (text) {
      const st: Style = { font: 'display', tracking: 0 }
      const cast = castOrder(c, info)[0]
      const right = !cast || compose(c, key, area, info)[cast.id].x < 0.5
      const w = 0.27 * W
      const block = (q: number) => { const n = wrap(text, st, q, w).length; return n * 3 * 1.12 * q }
      const count = wrap(text, st, 2.4 * u, w).length > 3 ? 1 : 3
      const s0 = largest((q) => q > 0 && block(q) * count * 1.1 <= (count === 1 ? 0.3 : 0.42) * area.base, 2.4 * u)
      let y = 0.26 * area.base
      ;[[0, 1], [0.05, 0.9], [0.01, 1.1]].slice(0, count).forEach(([dx, k]) => {
        const s = s0 * k, lines = wrap(text, st, s, w)
        const lw = Math.max(...lines.map((l) => measure(l, 'display', s)))
        const x = right ? W - m - lw - dx * W : m + dx * W
        for (let e = 0; e < 3; e++) lines.forEach((l, i) => l && (c.figures.length > 3 ? back : front).text('echo', l, x, y + (i + e * lines.length) * 1.12 * s, s, 'display', '#ffffff'))
        y += block(s) + 0.6 * s
      })
    }
    if (sub) {
      const f = subFit
      f.lines.forEach((l, i) => front.text('fuss', l, m, bottom - (f.lines.length - 1 - i) * f.size * 1.35, f.size, 'bold', '#ffffff', { tracking: -0.015 }))
    }
  }

  /** Größter Versalientitel für Breite, Höhe und Zeilenzahl */
  const fitCaps = (w: number, h: number, max: number, cap: number) => {
    const size = largestTitle((s) => {
      const l = s > 0 ? wrap(caps, DISPLAY, s, w) : []
      return l.length > 0 && l.length <= max && !caps.split(/\s+/).some((x) => measure(x, 'display', s, -0.012) > w) && (inkTop(l[0], 'display') + l.slice(1).reduce((a, x) => a + lead(x), 0)) * s <= h
    }, cap)
    // Zeilen ausgewogen umbrechen, damit kein Wort allein steht
    const lines = fitText(caps, DISPLAY, { max: size, width: w, lines: wrap(caps, DISPLAY, size, w).length, lead: 0.86 }).lines
    return { size, lines, h: (inkTop(lines[0], 'display') + lines.slice(1).reduce((a, x) => a + lead(x), 0) + low(lines[lines.length - 1])) * size }
  }
  const drawCaps = (to: typeof back, t: ReturnType<typeof fitCaps>, y: number, fill: string, center = false) => t.lines.forEach((l, i) => {
    y += (i ? lead(l) : inkTop(l, 'display')) * t.size
    to.text('titel', l, center ? (W - measure(l, 'display', t.size, -0.012)) / 2 : m, y, t.size, 'display', fill, { tracking: -0.012 })
  })

  if (key === 'plakat') {
    // Wie ein Tourplakat: Riesentitel vor den Personen, darunter Termine mit Punktlinien
    let y = bottom
    const rows = text.split('\n').map((l) => l.trim()).filter(Boolean)
    if (rows.length) {
      const st: Style = { font: 'bold', tracking: -0.005 }
      const cols = wide || rows.length > 9 ? 2 : 1, gap = 4 * u, cw = (inner - (cols - 1) * gap) / cols, per = Math.ceil(rows.length / cols)
      const cut = rows.map((l) => { const k = l.match(/^(.{2,24}?)(?:\s*[,;|]\s*|\s+[–—-]\s+|\s{2,})(.+)$/); return (k ? [k[1], k[2]] : [l, '']).map((v) => v.toLocaleUpperCase('de')) })
      const s = largest((q) => q > 0 && per * q * 1.42 <= H * 0.24 && cut.every(([a, b]) => measure(a, 'bold', q) + measure(b, 'bold', q) + (b ? 3 * q : 0) <= cw), 2.7 * u)
      if (s > 1.1 * u) {
        cut.forEach(([a, b], i) => {
          const x = m + Math.floor(i / per) * (cw + gap), ry = bottom - (per - 1 - (i % per)) * s * 1.42
          front.text('zeile', a, x, ry, s, 'bold', look.accent, { tracking: st.tracking })
          if (!b) return
          front.text('zeile', b, x + cw, ry, s, 'bold', look.accent, { tracking: st.tracking, right: true })
          const from = x + measure(a, 'bold', s) + 0.4 * s, to = x + cw - measure(b, 'bold', s) - 0.4 * s, dot = measure('..', 'bold', s) - measure('.', 'bold', s)
          const k = Math.floor((to - from) / dot)
          if (k > 1) front.text('punkte', '.'.repeat(k), from, ry, s, 'bold', look.accent)
        })
        y = bottom - (per - 1) * s * 1.42 - s * 0.74 - 3 * u
      } else y = footer(inkLow, false) - 3 * u
    }
    if (look.typo && caps) {
      const t = fitCaps(inner, H * (wide ? 0.34 : 0.27), 3, 44 * u)
      drawCaps(front, t, y - t.h, look.accent)
      y -= t.h
    }
    const over = look.typo ? sub : [title, sub].filter(Boolean).join('  ')
    if (over) {
      const f = fitText(over.toLocaleUpperCase('de'), { font: 'bold', tracking: 0 }, { max: 2.6 * u, width: inner, lines: 2, lead: 1.2 })
      y -= 1.8 * u
      f.lines.forEach((l, i) => front.text('unterzeile', l, m, y - (f.lines.length - 1 - i) * f.size * 1.2, f.size, 'bold', inkLow))
      y -= f.lines.length * f.size * 1.2
    }
    area.top = m + 1 * u
    area.base = Math.min(H, y + (H - y) * 0.42)
    floor = H - y + 10 * u
  }

  if (key === 'kopie') {
    // Fanzine: gotischer Titel oben, Schrift hochkant an den Seiten, unten ein schwarzer Balken
    const star = 3.4 * u, STAR = 'M180 0 L222 128 L356 128 L248 208 L290 338 L180 258 L70 338 L112 208 L4 128 L138 128 Z'
    let y = m
    if (look.typo && caps) {
      const t = fitCaps(inner - 2 * star - 4 * u, H * (wide ? 0.26 : 0.2), 2, 34 * u)
      drawCaps(back, t, m, inkTopC, true)
      y = m + t.h
    }
    if (look.shapes) for (const x of [m, W - m - star]) front.items.push({ kind: 'path', x, y: m, w: star, h: star * 0.95, d: STAR, fill: look.accent })
    const say = (look.typo ? [sub] : [title, sub]).filter(Boolean).join('  ').toLocaleUpperCase('de')
    const lw = say && text ? inner * 0.48 : inner
    const f = say ? fitText(say, { font: 'bold', tracking: 0 }, { max: 3.2 * u, width: lw, lines: 3, lead: 1.12 }) : null
    const q = text ? largest((v) => v > 0 && wrap(text, { font: 'medium' }, v, lw).length * v * 1.36 <= 13 * u, 1.75 * u) : 0
    const tl = text ? wrap(text, { font: 'medium' }, q, lw) : []
    const bh = Math.max(f ? f.lines.length * f.size * 1.12 : 0, tl.length * q * 1.36)
    area.base = H - (bh || signRoom() ? m + bh + (bh ? 2.6 : 1.4) * u + signRoom() * u : 0)
    if (bh || signRoom()) {
      patches.push({ kind: 'flaeche', x: -40, y: area.base, w: W + 80, h: H - area.base + 40, color: inkTopC, seed: 1 })
      f?.lines.forEach((l, i) => front.text('fuss', l, m, area.base + 2.6 * u + (0.76 + i * 1.12) * f.size, f.size, 'bold', look.base))
      tl.forEach((l, i) => l && front.text('fuss', l, W - m, area.base + 2.6 * u + (0.8 + i * 1.36) * q, q, 'medium', look.base, { right: true }))
    }
    area.top = y + (caps && look.typo ? -1.5 : 2) * u
  }

  if (key === 'glut') {
    // Alles in einer Farbe, die Körper lösen sich nach unten in ihr auf
    let y = m
    if (look.typo && caps) {
      const t = fitCaps(inner, H * (wide ? 0.42 : 0.26), 2, 50 * u)
      drawCaps(back, t, m, look.accent, true)
      y = m + t.h - cap * t.size * 0.42
    }
    if (look.shapes) {
      const d = Math.min(W, H) * (0.78 + r() * 0.12), px = W * (0.5 + (r() - 0.5) * 0.2)
      ;[1.35, 1].forEach((k, i) => patches.push({ kind: 'kreis', x: px - (d * k) / 2, y: H * 0.56 - (d * k) / 2, w: d * k, h: d * k, color: tint(look.base, '#ffffff', 0.08 + i * 0.09), seed: 1 }))
    }
    area.top = y
    const f = footer(inkLow, !look.typo)
    floor = Math.min(H * 0.42, (H - f) * 2.6 + 6 * u)
  }

  if (key === 'schnitt') {
    let y = bottom
    if (sub || text || !look.typo) y = footer(inkLow, !look.typo) - 3.2 * u
    if (look.typo && caps) {
      const t = fitCaps(inner, H * (wide ? 0.2 : 0.15), 2, 26 * u)
      drawCaps(front, t, y - t.h, look.accent)
      y -= t.h + 4 * u
    }
    area.base = y
    area.top = m
    area.big = true
  }

  if (key === 'nebel') {
    // Titel dreimal: hinter, zwischen und vor den Personen
    const f = footer(inkLow, !look.typo)
    floor = f < bottom ? Math.min(H * 0.3, (H - f) * 2) : 0
    area.top = m + 4 * u
    if (look.typo && caps) {
      const t = fitCaps(inner, H * (wide ? 0.26 : 0.17), caps.length > 16 ? 2 : 1, 26 * u)
      const last = f - 4 * u - t.h, first = m
      drawCaps(back, t, first, look.accent, true)
      if (t.lines.length === 1) drawCaps(back, t, (first + last) / 2, look.accent, true)
      drawCaps(front, t, last, look.accent, true)
      area.top = m + t.h * 0.62
    }
  }

  if (key === 'raster') {
    let y = footer(inkTopC, !look.typo)
    if (look.typo && caps) {
      const t = fitCaps(inner, H * (wide ? 0.24 : 0.18), 2, 40 * u)
      if (y < bottom) y -= 3 * u
      drawCaps(front, t, y - t.h, look.accent)
      y -= t.h
    }
    floor = y < bottom ? Math.min(H * 0.45, (H - y) * 1.7 + 8 * u) : 0
  }

  const auto = key === 'raster' ? {} : compose(c, key, area, info)
  const min = Math.min(W, H)
  const figures: PlacedFigure[] = key === 'raster' ? panels(castOrder(c, info), W, H, info) : c.figures.map((f) => {
    const p = c.placements?.[f.id] ?? auto[f.id]
    const h = p.s * min, w = h * aspect(f, info)
    const cx = p.x * W, cy = p.y * H
    const straight = Math.abs(p.rot) < 0.5
    const e = 0.5
    const [l, ri] = p.flip ? [f.cut.r, f.cut.l] : [f.cut.l, f.cut.r]
    // Angeschnittene Körperkanten weich auslaufen lassen, wenn sie mitten im Poster lägen. „Fragment“ zeigt harte Schnitte.
    const soft = key !== 'fragment'
    const fl = soft && l && cx - w / 2 > e, fr = soft && ri && cx + w / 2 < W - e
    const fade = { l: p.flip ? fr : fl, r: p.flip ? fl : fr, t: false, b: soft && f.cut.b && (!straight || cy + h / 2 < (key === 'plakat' ? H : Math.min(area.base, H)) - e) }
    return { id: f.id, imageId: f.imageId, maskId: f.maskId, box: f.box, lo: f.lo, hi: f.hi, mid: f.mid, fade, ...(f.fx ? { fx: f.fx } : {}), face: faceOf(f, cy, h), cx, cy, w, h, rot: p.rot, flip: p.flip, z: p.z }
  }).sort((a, b) => a.z - b.z)

  const extras = (behind: boolean) => c.extras.filter((e) => e.behind === behind).flatMap((e) => extraItem(e, W, H) ?? [])
  const layer = (l: 'grund' | 'figuren'): SceneItem => ({ kind: 'layer', layer: l, x: 0, y: 0, w: W, h: H })
  const clipped = key === 'sonne' || key === 'echo' || key === 'kopie' || key === 'schnitt'
  return {
    width: W, height: H,
    items: [layer('grund'), ...back.items, ...extras(true), layer('figuren'), ...front.items, ...extras(false)],
    collage: { width: W, height: H, u, seed: c.seed, look, ...(ground ? { ground } : {}), ...(kind === 'grunge' ? { quiet: quietZones([...back.items, ...front.items], u) } : {}), patches, figures, clipY: clipped ? area.base : H + 50, floor },
  }
}

/** Ganze Fotos ohne Freisteller als lückenlose Felder. Der Ausschnitt richtet sich nach dem Gesicht. */
function panels(cast: Collage['figures'], W: number, H: number, info: (id: string) => ImageAsset | undefined): PlacedFigure[] {
  const n = cast.length, wide = W > H
  if (!n) return []
  // Das erste Foto bekommt eine eigene Reihe, die übrigen teilen sich den Rest.
  const across = wide ? H : W, along = wide ? W : H
  const lines: number[] = n === 1 ? [1] : n === 2 ? [1, 1] : [1]
  for (let rest = n - lines.reduce((a, b) => a + b, 0); rest > 0;) { const k = Math.min(rest === 4 ? 2 : 3, rest); lines.push(k); rest -= k }
  const weight = lines.map((k, i) => (n > 2 && !i ? 1.35 : k === 1 ? 1 : 0.85)), sum = weight.reduce((a, b) => a + b, 0)
  const out: PlacedFigure[] = []
  let at = 0, i = 0
  lines.forEach((k, l) => {
    const deep = (along * weight[l]) / sum
    for (let j = 0; j < k; j++, i++) {
      const f = cast[i], a = info(f.imageId) ?? { width: 3, height: 4, mid: 0.45 }
      const [x, y, w, h] = wide ? [at, (across * j) / k, deep, across / k] : [(across * j) / k, at, across / k, deep]
      const r = w / h / (a.width / a.height), { head } = shapeOf(f)
      // Kleine Personen in weiten Konzertfotos näher heranholen
      const near = f.face ? Math.min(1, Math.max(0.4, (head.h * f.box.h) / Math.min(1, 1 / r) / 0.17)) : 1
      const bw = Math.min(1, r) * near, bh = Math.min(1, 1 / r) * near
      const hx = f.box.x + head.x * f.box.w, hy = f.box.y + head.y * f.box.h
      const clamp = (v: number, s: number) => Math.min(1 - s, Math.max(0, v))
      out.push({
        id: f.id, imageId: f.imageId, maskId: null, box: { x: clamp((hx * 0.6 + (f.box.x + f.box.w / 2) * 0.4) - bw / 2, bw), y: clamp(hy - bh * 0.36, bh), w: bw, h: bh },
        lo: f.lo, hi: f.hi, mid: f.mid, ...(f.fx ? { fx: f.fx } : {}), fade: { l: false, t: false, r: false, b: false }, cx: x + w / 2, cy: y + h / 2, w, h, rot: 0, flip: false, z: i,
      })
    }
    at += deep
  })
  return out
}

/** Vom Scheitel bis unter das Kinn */
function faceOf(f: Collage['figures'][number], cy: number, h: number) {
  const { head } = shapeOf(f)
  return { from: cy - h / 2 + (head.y - head.h / 2 - 0.02) * h, to: cy - h / 2 + (head.y + head.h / 2 + 0.04) * h }
}

function tint(a: string, b: string, t: number) {
  const p = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), q = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

/** Aktuelle Lage aller Figuren als feste Werte, damit man von dort weiterarbeiten kann. */
export function freeze(scene: Scene): Record<string, { x: number; y: number; s: number; rot: number; flip: boolean; z: number }> {
  const min = Math.min(scene.width, scene.height)
  return Object.fromEntries((scene.collage?.figures ?? []).map((f, i) => [f.id, { x: f.cx / scene.width, y: f.cy / scene.height, s: f.h / min, rot: f.rot, flip: f.flip, z: i }]))
}
