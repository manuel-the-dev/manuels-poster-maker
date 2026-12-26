import type { AlbumDoc } from '../poster/types'

export function formatLength(sec: number): string {
  const s = Math.round(sec)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

export function parseLength(t: string): number | null {
  const m = t.trim().match(/^(?:(\d+):)?(\d{1,3}):([0-5]\d)$/)
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null
}

export const autoCount = (d: AlbumDoc) => {
  const n = d.tracks.filter((t) => t.title.trim()).length
  return n === 0 ? '' : n === 1 ? '1 Song' : `${n} Songs`
}

/** Leer, solange eine Länge fehlt: eine falsche Summe wäre schlechter als keine. */
export const autoTotal = (d: AlbumDoc) => {
  const list = d.tracks.filter((t) => t.title.trim())
  const sec = list.map((t) => parseLength(t.length))
  return list.length && sec.every((s) => s !== null) ? formatLength(sec.reduce<number>((a, b) => a + b!, 0)) : ''
}

/** "2023-06-30…" → "30. Juni 2023"; unvollständige Daten bleiben beim Jahr. */
export function formatDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d\d)-(\d\d)/)
  if (!m) return iso.slice(0, 4)
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}
