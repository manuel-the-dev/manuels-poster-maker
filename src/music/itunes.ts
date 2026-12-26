import { formatDate, formatLength } from '../lib/time'
import { cachedJson, get, getJson } from './http'
import { findArtists, isExact, lead, type Tip } from './songs'
import type { AlbumData, Hit } from './types'

const API = 'https://itunes.apple.com'
const COUNTRY = 'DE'

interface Raw {
  wrapperType: string; kind?: string; artistId: number; artistName: string; collectionArtistName?: string
  collectionId?: number; collectionName?: string; artworkUrl100?: string; releaseDate?: string
  trackCount?: number; trackName?: string; trackNumber?: number; discNumber?: number; trackTimeMillis?: number; copyright?: string
}
type Reply = { results: Raw[] }

export const norm = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Apple hängt „ - Single“ und „ - EP“ an den Titel; das gehört nicht aufs Poster. */
export function splitName(name: string, count: number): { title: string; kind: Hit['kind'] } {
  const m = name.match(/^(.*) - (Single|EP)$/)
  if (m) return { title: m[1], kind: m[2] as Hit['kind'] }
  return { title: name, kind: count === 1 ? 'Single' : 'Album' }
}

const tokens = (s: string) => norm(s).split(' ').filter(Boolean)

/** Trifft die Eingabe diesen Song? Jedes Wort muss in Titel oder Künstler vorkommen, mindestens eines im Titel. */
export function matchesSong(q: string, track: string, artist: string): boolean {
  const inTitle = ` ${norm(track)}`, inArtist = ` ${norm(artist)}`
  const words = tokens(q)
  return words.length > 0 && words.every((w) => inTitle.includes(` ${w}`) || inArtist.includes(` ${w}`)) &&
    words.some((w) => inTitle.includes(` ${w}`) && !inArtist.includes(` ${w}`))
}

/** Alle Songs dieser Künstler. Der Umweg über die Künstlernummer liefert auch, was die Textsuche verschweigt. */
async function songsOf(who: Tip[], signal?: AbortSignal): Promise<Raw[]> {
  const ask = (path: string) => cachedJson<Reply>(`${API}/${path}&country=${COUNTRY}`, signal).then((r) => r.results, () => { signal?.throwIfAborted(); return [] as Raw[] })
  const found = await Promise.all(who.map((t) => ask(`search?term=${encodeURIComponent(t.artist)}&entity=musicArtist&limit=10`)))
  // Namen gibt es mehrfach; die ersten Gleichnamigen genügen.
  const ids = who.flatMap((t, i) => found[i].filter((r) => norm(r.artistName) === norm(t.artist)).slice(0, 3).map((r) => r.artistId))
  return ids.length ? ask(`lookup?id=${ids.join(',')}&entity=song&limit=200`) : []
}

export async function searchItunes(q: string, signal?: AbortSignal): Promise<Hit[]> {
  const term = encodeURIComponent(norm(q) || q)
  const find = (entity: string, limit: number) => cachedJson<Reply>(`${API}/search?term=${term}&entity=${entity}&country=${COUNTRY}&limit=${limit}`, signal)
  const [albums, songs, tips] = await Promise.all([find('album', 50), find('song', 200), findArtists(q, signal)])
  const best = tips.some((t) => t.exact) ? tips.filter((t) => t.exact).slice(0, 3) : tips.slice(0, 2)
  const known = await songsOf(best.filter((t) => !songs.results.some((r) => r.trackName && norm(lead(r.artistName)) === norm(t.artist) && isExact(q, r.trackName, r.artistName))), signal)
  const fame = new Map(tips.map((t) => [norm(t.artist), t.count]))

  // Die Suche allein ist lückenhaft: Kommt ein Künstlername in der Eingabe vor, seine Diskografie bzw. Songs nachladen.
  const n = ` ${norm(q)} `
  const artists = new Map<number, string>()
  for (const r of [...albums.results, ...songs.results]) {
    const a = norm(r.artistName)
    if (a.length > 1 && n.includes(` ${a} `)) artists.set(r.artistId, a)
  }
  const more = async (ids: number[], entity: string) => (ids.length
    ? (await cachedJson<Reply>(`${API}/lookup?id=${ids.slice(0, 6).join(',')}&entity=${entity}&country=${COUNTRY}&limit=200`, signal).catch(() => { signal?.throwIfAborted(); return { results: [] as Raw[] } })).results
    : [])
  const exact = [...artists].filter(([, a]) => ` ${a} ` === n).map(([id]) => id)
  const partly = [...artists].filter(([, a]) => ` ${a} ` !== n).sort((a, b) => b[1].length - a[1].length).map(([id]) => id)
  const [disco, own] = await Promise.all([more(exact, 'album'), more(partly, 'song')])

  const hits = new Map<number, Hit>()
  const add = (r: Raw, song?: string) => {
    if (!r.collectionId || !r.collectionName) return
    const old = hits.get(r.collectionId)
    if (old) { old.song ??= song; return }
    const { title, kind } = splitName(r.collectionName, r.trackCount ?? 0)
    hits.set(r.collectionId, {
      key: `it${r.collectionId}`, source: 'itunes', id: String(r.collectionId), title, kind, song, fame: fame.get(norm(lead(r.collectionArtistName ?? r.artistName))),
      artist: r.collectionArtistName ?? r.artistName, year: (r.releaseDate ?? '').slice(0, 4), trackCount: r.trackCount ?? null,
      thumb: (r.artworkUrl100 ?? '').replace(/\/[^/]+$/, '/200x200bb.jpg'),
    })
  }
  for (const r of [...disco, ...albums.results]) if (r.wrapperType === 'collection') add(r)
  // Manche Alben kennt nur die Songsuche: über den Albumnamen ihrer Songs aufnehmen.
  for (const r of songs.results) if (matchesSong(q, r.collectionName ?? '', r.collectionArtistName ?? r.artistName)) add(r)
  for (const r of [...songs.results, ...own, ...known])
    if (r.wrapperType === 'track' && r.kind === 'song' && r.trackName && matchesSong(q, r.trackName, r.artistName)) add(r, r.trackName)
  return [...hits.values()]
}

/** "℗ 2023 Label, under exclusive license to …" → "Label" */
export const labelFrom = (c: string) =>
  c.replace(/^.*℗\s*(?=\d{4})/, '').replace(/^(?:\s*(?:℗|©|\([PC]\)|\d{4}|[&,/]))+\s*/i, '').split(/,?\s+\(?(?:under (?:exclusive )?licen[sc]e|a division of|distributed by|marketed by|exclusively)/i)[0].trim()

export async function loadItunes(hit: Hit): Promise<AlbumData> {
  const { results } = await getJson<Reply>(`${API}/lookup?id=${hit.id}&entity=song&country=${COUNTRY}&limit=200`)
  const album = results.find((r) => r.wrapperType === 'collection')
  const songs = results
    .filter((r) => r.wrapperType === 'track' && r.kind === 'song')
    .sort((a, b) => (a.discNumber ?? 1) - (b.discNumber ?? 1) || (a.trackNumber ?? 0) - (b.trackNumber ?? 0))
  return {
    title: hit.title, artist: hit.artist, year: album?.releaseDate?.slice(0, 4) ?? hit.year,
    release: formatDate(album?.releaseDate ?? hit.year), label: labelFrom(album?.copyright ?? ''),
    tracks: songs.map((s) => ({ title: s.trackName ?? '', length: s.trackTimeMillis ? formatLength(s.trackTimeMillis / 1000) : '' })),
    cover: await largestCover(album?.artworkUrl100 ?? hit.thumb),
  }
}

/** Apple begrenzt eine zu große Anfrage auf die Originalgröße; „-100“ ist die höchste JPEG-Qualität. */
async function largestCover(url: string): Promise<Blob | null> {
  if (!url) return null
  const base = url.replace(/\/[^/]+$/, '')
  for (const size of ['10000x10000-100.jpg', '10000x10000bb.jpg', '3000x3000bb.jpg', '1200x1200bb.jpg']) {
    const r = await get(`${base}/${size}`, { timeout: 60_000 }).catch(() => null)
    if (r?.ok) return r.blob()
  }
  return null
}
