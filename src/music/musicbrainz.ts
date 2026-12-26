import { formatDate, formatLength } from '../lib/time'
import { get, getJson, wait } from './http'
import { matchesSong, norm } from './itunes'
import type { AlbumData, Hit } from './types'

const API = 'https://musicbrainz.org/ws/2'
const COVERS = 'https://coverartarchive.org/release-group'

interface Credit { name: string; joinphrase?: string }
interface Group { id: string; title: string; 'primary-type'?: string; 'first-release-date'?: string; 'artist-credit': Credit[] }
interface Release {
  date?: string; status?: string; 'label-info'?: { label: { name: string } | null }[]
  media: { format?: string; tracks?: { title: string; length: number | null }[] }[]
}

const credit = (c: Credit[]) => c.map((a) => a.name + (a.joinphrase ?? '')).join('')

/** MusicBrainz erlaubt eine Anfrage pro Sekunde und antwortet sonst mit 503. */
let next = 0
export async function mb<T>(path: string, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const now = Date.now()
    const at = Math.max(now, next)
    next = at + 1100
    if (at > now) await wait(at - now)
    signal?.throwIfAborted()
    try { return await getJson<T>(`${API}/${path}`, signal) } catch (e) {
      signal?.throwIfAborted()
      if (attempt >= 6) throw e
      await wait(1000 * (attempt + 1))
    }
  }
}

interface Recording { title: string; 'artist-credit': Credit[]; releases?: { title: string; 'artist-credit'?: Credit[]; date?: string; status?: string; 'release-group': { id: string; title: string; 'primary-type'?: string } }[] }

const kindOf = (t?: string): Hit['kind'] => (t === 'Single' ? 'Single' : t === 'EP' ? 'EP' : 'Album')

export async function searchMusicBrainz(q: string, signal?: AbortSignal): Promise<Hit[]> {
  const s = `"${q.replace(/["\\]/g, ' ')}"`
  const words = norm(q).split(' ').filter(Boolean).map((w) => `(recording:${w} OR artist:${w})`).join(' AND ')
  const groups = await mb<{ 'release-groups': Group[] }>(`release-group?query=${encodeURIComponent(`artist:${s} OR releasegroup:${s}`)}&fmt=json&limit=60`, signal)
  const songs = await mb<{ recordings: Recording[] }>(`recording?query=${encodeURIComponent(words)}&fmt=json&limit=60`, signal)
    .catch(() => { signal?.throwIfAborted(); return { recordings: [] as Recording[] } })
  const hits = new Map<string, Hit>()
  const add = (id: string, h: Pick<Hit, 'title' | 'artist' | 'year' | 'kind' | 'song'>) => {
    const old = hits.get(id)
    if (old) old.song ??= h.song
    else hits.set(id, { key: `mb${id}`, source: 'musicbrainz', id, trackCount: null, thumb: `${COVERS}/${id}/front-250`, ...h })
  }
  for (const g of groups['release-groups']) add(g.id, { title: g.title, artist: credit(g['artist-credit']), year: (g['first-release-date'] ?? '').slice(0, 4), kind: kindOf(g['primary-type']) })
  for (const r of songs.recordings) {
    const artist = credit(r['artist-credit'])
    if (!matchesSong(q, r.title, artist)) continue
    for (const x of r.releases ?? []) add(x['release-group'].id, { title: x['release-group'].title, artist: x['artist-credit'] ? credit(x['artist-credit']) : artist, year: (x.date ?? '').slice(0, 4), kind: kindOf(x['release-group']['primary-type']), song: r.title })
  }
  return [...hits.values()]
}

export async function loadMusicBrainz(hit: Hit): Promise<AlbumData> {
  const r = await mb<{ releases: Release[] }>(`release?release-group=${hit.id}&inc=recordings+media+labels&fmt=json&limit=25`)
  const total = (x: Release) => x.media.reduce((a, d) => a + (d.tracks?.length ?? 0), 0)
  const timed = (x: Release) => x.media.every((d) => d.tracks?.every((t) => t.length))
  // Offizielle Erstveröffentlichung mit vollständigen Längen bevorzugen.
  const best = r.releases.filter(total).sort((a, b) =>
    Number(b.status === 'Official') - Number(a.status === 'Official') ||
    Number(timed(b)) - Number(timed(a)) || (a.date || '9999').localeCompare(b.date || '9999'))[0]
  const cover = await get(`${COVERS}/${hit.id}/front`, { timeout: 60_000 }).catch(() => null)
  return {
    title: hit.title, artist: hit.artist, year: hit.year,
    release: formatDate(best?.date?.startsWith(hit.year) ? best.date : hit.year),
    label: best?.['label-info']?.map((l) => l.label?.name).find((n) => n && !n.startsWith('[')) ?? '',
    tracks: (best?.media ?? []).flatMap((d) => d.tracks ?? []).map((t) => ({ title: t.title, length: t.length ? formatLength(t.length / 1000) : '' })),
    cover: cover?.ok ? await cover.blob() : null,
  }
}
