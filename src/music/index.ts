import { loadItunes, norm, searchItunes } from './itunes'
import { loadMusicBrainz, searchMusicBrainz } from './musicbrainz'
import type { AlbumData, Hit } from './types'

const rank = { Album: 0, EP: 1, Single: 2 }

/** Exakter Künstler, exakter Albumtitel, exakter Song, dann Teiltreffer; darin Alben vor EPs vor Singles, neueste zuerst. */
export function sort(hits: Hit[], q: string) {
  const n = norm(q)
  const both = (a: string, b: string) => `${a} ${b}` === n || `${b} ${a}` === n
  const score = (h: Hit) => {
    const a = norm(h.artist), t = norm(h.title)
    if (a === n) return 0
    if (t === n || both(a, t)) return h.kind === 'Single' ? 2 : 1
    if (h.song) {
      // Zusätze wie „(feat. …)“ zählen beim Vergleich nicht mit.
      const s = norm(h.song.replace(/\s*[([].*$/, ''))
      return s === n || both(a, s) ? 2 : 3
    }
    return ` ${a} `.includes(` ${n} `) || t.includes(n) ? 4 : 5
  }
  const rated = hits.map((h, i) => ({ h, i, s: score(h) }))
  // Zufallstreffer der Dienste nur zeigen, wenn es nichts Besseres gibt.
  const good = rated.filter((x) => x.s < 5)
  return (good.length ? good : rated)
    .sort((a, b) => a.s - b.s || rank[a.h.kind] - rank[b.h.kind] || (a.s < 2 ? b.h.year.localeCompare(a.h.year) : a.i - b.i))
    .map((x) => x.h)
}

export async function search(q: string, source: 'auto' | 'musicbrainz' = 'auto', signal?: AbortSignal): Promise<{ hits: Hit[]; source: Hit['source'] }> {
  if (source === 'auto') {
    try {
      const hits = await searchItunes(q, signal)
      if (hits.length) return { hits: sort(hits, q), source: 'itunes' }
    } catch { signal?.throwIfAborted() }
  }
  return { hits: sort(await searchMusicBrainz(q, signal), q), source: 'musicbrainz' }
}

export const load = (hit: Hit): Promise<AlbumData> => (hit.source === 'itunes' ? loadItunes(hit) : loadMusicBrainz(hit))
