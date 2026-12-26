import { loadItunes, norm, searchItunes } from './itunes'
import { loadMusicBrainz, searchMusicBrainz } from './musicbrainz'
import { isExact } from './songs'
import type { AlbumData, Hit } from './types'

const rank = { Album: 0, EP: 1, Single: 2 }

/** Exakter Künstler, dann exakter Album- oder Songtitel, dann Teiltreffer; darin die bekanntesten zuerst, Alben vor EPs vor Singles. */
export function sort(hits: Hit[], q: string) {
  const n = norm(q)
  const both = (a: string, b: string) => `${a} ${b}` === n || `${b} ${a}` === n
  const score = (h: Hit) => {
    const a = norm(h.artist), t = norm(h.title)
    if (a === n) return 0
    if (t === n || both(a, t)) return 1
    if (h.song) {
      // DJ-Mixe enthalten den Song nur als Ausschnitt.
      return isExact(q, h.song, h.artist) && !/\((?:mixed|gemischt)\)/i.test(h.song) ? 1 : 3
    }
    return ` ${a} `.includes(` ${n} `) || t.includes(n) ? 4 : 5
  }
  const rated = hits.map((h, i) => ({ h, i, s: score(h) }))
  // Zufallstreffer der Dienste nur zeigen, wenn es nichts Besseres gibt.
  const good = rated.filter((x) => x.s < 5)
  return (good.length ? good : rated)
    .sort((a, b) => a.s - b.s || (a.s > 0 ? (b.h.fame ?? 0) - (a.h.fame ?? 0) : 0) || rank[a.h.kind] - rank[b.h.kind] || (a.s < 1 ? b.h.year.localeCompare(a.h.year) : a.i - b.i))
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
