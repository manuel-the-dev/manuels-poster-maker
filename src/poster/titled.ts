import { contrast } from './color'
import { customTitle, isScript, inkBox, measure, withTitleFont } from './fonts'
import { largest } from './text'
import type { AlbumDoc, Scene, SceneItem, TitleFont } from './types'

/**
 * Setzt ein Poster mit den Schrifteinstellungen. Läuft der Titel damit aus dem Blatt,
 * in andere Texte oder nimmt er den Songs den Platz, wird er schrittweise kleiner.
 */
export function titled(doc: AlbumDoc, own: TitleFont | null, layout: (d: AlbumDoc) => Scene): Scene {
  const font = doc.titleFont ?? own, { letters, color } = doc.titleStyle
  const turn = (t: string) => (letters === 'klein' ? t.toLocaleLowerCase('de') : letters === 'gross' ? t.toLocaleUpperCase('de')
    // Lauter Großbuchstaben sind in Schreibschrift unlesbar: DELUXE wird zu Deluxe.
    : letters === null && isScript(font) ? t.replace(/\p{Lu}{3,}/gu, (w) => w[0] + w.slice(1).toLocaleLowerCase('de')) : t)
  const sign = signOf(doc)
  let d = letters === 'klein' || letters === 'gross' || (letters === null && isScript(font)) ? { ...doc, title: turn(doc.title), collage: { ...doc.collage, title: turn(doc.collage.title) } } : doc
  // Unterschrift und Code teilen sich die unterste Zeile, der Code steht dann links.
  if (sign) d = { ...d, spotify: { ...d.spotify, show: false } }
  const set = (size: number) => withTitleFont(font, () => layout(d), { ...doc.titleStyle, size }, doc.textFont, !!sign, doc.songFont)
  let scene = set(doc.titleStyle.size)
  if (customTitle(font, doc.titleStyle)) {
    const least = songSize(withTitleFont(own, () => layout(d), null, doc.textFont, !!sign, doc.songFont)) * 0.8
    if (!settled(scene, least)) {
      // Größte passende Stufe durch Halbieren suchen
      let lo = 14, hi = 0, best = set(doc.titleStyle.size * 0.88 ** lo)
      while (lo - hi > 1) {
        const mid = (lo + hi) >> 1, s = set(doc.titleStyle.size * 0.88 ** mid)
        if (settled(s, least)) { lo = mid; best = s } else hi = mid
      }
      scene = best
    }
  }
  if (color) {
    // Abgeschwächte Wiederholungen des Titels behalten ihren Ton.
    const big = scene.items.flatMap((i) => (i.kind === 'text' && i.role === 'titel' ? [i] : []))
    const count = new Map<string, number>()
    for (const i of big) count.set(i.fill, (count.get(i.fill) ?? 0) + 1)
    const ghost = big.length > 2 && count.size === 2 ? [...count].sort((a, b) => b[1] - a[1])[0][0] : null
    for (const i of big) if (i.fill !== ghost) i.fill = color
  }
  if (doc.mode === 'album' && (doc.songColor || doc.textColor)) for (const i of scene.items) {
    if (i.kind !== 'text' || i.role === 'titel' || i.role === 'echo') continue
    i.fill = (SONG.has(i.role) ? doc.songColor : doc.textColor) ?? i.fill
  }
  if (sign) addSign(scene, doc, sign)
  return scene
}

const SONG = new Set(['song', 'nr', 'zeit', 'punkte'])

/** Text der Unterschrift; leer, wenn keine auf das Poster soll */
export function signOf(doc: AlbumDoc): string {
  const c = doc.mode === 'collage', name = (c && doc.collage.title.trim()) || doc.artist.trim()
  const souly = /(^|[^\p{L}])souly([^\p{L}]|$)/iu.test(name)
  if (!(doc.sign.show ?? souly)) return ''
  return doc.sign.text?.trim() ?? (souly ? 'Souly' : name)
}

function addSign(s: Scene, doc: AlbumDoc, text: string) {
  const { width: W, height: H } = s, u = Math.min(W, H) / 100, m = 6.5 * u, y0 = H - m - 5.6 * u
  // Bilder und Schrift, die bis nach unten reichen, engen die Zeile ein.
  let l = m, r = W - m
  for (const i of s.items) {
    const b = i.kind === 'text' ? inkBox(i) : i
    if (i.kind === 'layer' || (i.kind === 'path' && i.deco) || (i.kind !== 'text' && i.w >= W - 0.01) || b.y + b.h <= y0 + 0.5 * u || b.y >= H - m) continue
    if (b.x + b.w / 2 < W / 2) l = Math.max(l, b.x + b.w + 3 * u)
    else r = Math.min(r, b.x - 3 * u)
  }
  // Gerechnete Cover stehen nicht mehr in der Liste, sondern bei den Figuren.
  if (doc.mode === 'album') for (const f of s.collage?.figures ?? []) {
    if (f.cy + f.h / 2 <= y0 + 0.5 * u || f.w >= W - 0.01) continue
    if (f.cx < W / 2) l = Math.max(l, f.cx + f.w / 2 + 3 * u)
    else r = Math.min(r, f.cx - f.w / 2 - 3 * u)
  }
  const back = s.items[0].kind === 'rect' ? s.items[0].fill ?? '#000000' : s.collage?.look.base ?? '#000000'
  const from = ['fakt', 'info', 'fuss', 'unterzeile'].flatMap((q) => s.items.filter((i): i is Extract<SceneItem, { kind: 'text' }> => i.kind === 'text' && i.role === q))[0]
  const fill = from?.fill ?? (contrast(back, '#ffffff') > contrast(back, '#0a0a0a') ? '#ffffff' : '#0a0a0a')
  const code = doc.mode === 'album' && doc.spotify.show ? doc.spotify.path : null, cw = Math.min(17 * u, (r - l) * 0.5)
  const font = doc.sign.font, room = r - l - (code ? cw + 3 * u : 0)
  const item = (size: number): Extract<SceneItem, { kind: 'text' }> => ({ kind: 'text', role: 'unterschrift', text, font, size, x: 0, y: 0, w: measure(text, font, size), tracking: 0, tnum: false, fill })
  const size = largest((q) => { if (!q) return true; const b = inkBox(item(q)); return b.w <= room && b.h <= 6 * u }, 10 * u)
  if (size > 0.5 * u) {
    const t = item(size), b = inkBox(t)
    s.items.push({ ...t, x: r - b.x - b.w, y: H - m + 0.5 * u - b.y - b.h })
  }
  if (code) s.items.push({ kind: 'path', x: l, y: H - m - 0.7 * u - cw / 6, w: cw, h: cw / 6, d: code, fill })
}

const songSize = (s: Scene) => { const i = s.items.find((x) => x.kind === 'text' && x.role === 'song'); return i?.kind === 'text' ? i.size : 0 }

export function settled(s: Scene, least: number): boolean {
  const edge = 0.025 * Math.min(s.width, s.height)
  if (songSize(s) < least) return false
  const texts = s.items.flatMap((i) => (i.kind === 'text' && i.role !== 'punkte' ? [{ i, b: inkBox(i) }] : []))
  const heads = texts.filter(({ i }) => i.role === 'titel')
  for (const { b } of heads) if (b.x < edge || b.y < edge || b.x + b.w > s.width - edge || b.y + b.h > s.height - edge) return false
  // Schwünge dürfen den Künstlernamen leicht berühren, Songs und Angaben nie.
  return !heads.some(({ b: p }) => texts.some(({ i, b: q }) => i.role !== 'titel' && i.role !== 'künstler' && i.role !== 'echo' && p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h))
}
