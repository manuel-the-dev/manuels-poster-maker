import { get } from './http'
import { norm } from './itunes'
import { mb } from './musicbrainz'

export interface SpotifyRef { type: string; id: string }

/** Liest Spotify-Links und -URIs, auch mit Sprachkürzel und Anhängen. */
export function parseSpotify(text: string): SpotifyRef | null {
  const m = text.trim().match(/^(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(album|track|artist|playlist)\/|spotify:(album|track|artist|playlist):)([A-Za-z0-9]{22})(?![A-Za-z0-9])/)
  return m ? { type: m[1] ?? m[2], id: m[3] } : null
}

export const spotifyUrl = (r: SpotifyRef) => `https://open.spotify.com/${r.type}/${r.id}`

/** Fragt Spotify nach dem Titel hinter einem Link; null, wenn es ihn nicht (mehr) gibt. */
export async function spotifyTitle(r: SpotifyRef): Promise<string | null> {
  const res = await get(`https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl(r))}`)
  if (res.status === 404 || res.status === 400) return null
  if (!res.ok) throw new Error('Spotify antwortet nicht')
  return ((await res.json()) as { title?: string }).title ?? ''
}

/** Maße des Codes ohne Rand: Logo plus 23 Balken. */
export const CODE_W = 360
export const CODE_H = 60

/**
 * Holt den Original-Code von Spotify und macht daraus eine einzige Kontur (360 × 60 Einheiten).
 * Form und Abstände bleiben unverändert, sonst wäre der Code nicht mehr lesbar.
 */
export async function spotifyCode(r: SpotifyRef): Promise<string> {
  const res = await get(`https://scannables.scdn.co/uri/plain/svg/000000/white/640/spotify:${r.type}:${r.id}`)
  if (!res.ok) throw new Error('Spotify liefert keinen Code')
  return codePath(await res.text())
}

export function codePath(svg: string): string {
  const n = (v: number) => String(Math.round(v * 1000) / 1000)
  let d = ''
  let bars = 0
  for (const [, x0, y0, w0, h0, r0] of svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="([\d.]+)"/g)) {
    const x = +x0 - 20, y = +y0 - 20, w = +w0, h = +h0, r = Math.min(+r0, w / 2, h / 2), k = r * 0.44772
    d += `M${n(x)} ${n(y + r)}C${n(x)} ${n(y + k)} ${n(x + k)} ${n(y)} ${n(x + r)} ${n(y)}L${n(x + w - r)} ${n(y)}C${n(x + w - k)} ${n(y)} ${n(x + w)} ${n(y + k)} ${n(x + w)} ${n(y + r)}L${n(x + w)} ${n(y + h - r)}C${n(x + w)} ${n(y + h - k)} ${n(x + w - k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)}L${n(x + r)} ${n(y + h)}C${n(x + k)} ${n(y + h)} ${n(x)} ${n(y + h - k)} ${n(x)} ${n(y + h - r)}Z`
    bars++
  }
  // Das Logo liegt bei Spotify um (20, 20) versetzt, also genau im Ursprung der beschnittenen Fläche.
  const logo = svg.match(/<g transform="translate\(20,\s*20\)"><path[^>]* d="([MCLZ\d.,\s-]+)"/)?.[1]
  if (bars !== 23 || !logo) throw new Error('Unbekanntes Format des Spotify-Codes')
  return d + logo.replace(/[\s,]+/g, ' ')
}

interface Rel { title: string; media?: { 'track-count': number }[]; relations?: { url?: { resource: string } }[] }

/** Sucht den Spotify-Link eines Albums über MusicBrainz und bestätigt ihn bei Spotify. */
export async function findSpotify(artist: string, title: string, trackCount: number): Promise<{ ref: SpotifyRef; title: string } | null> {
  const clean = (s: string) => s.replace(/\s*[([].*$/, '').replace(/["\\]/g, ' ').trim() || s.replace(/["\\]/g, ' ')
  const lead = artist.split(/\s*(?:,|&| feat\.? | x )\s*/i)[0]
  const q = `artist:"${clean(lead)}" AND releasegroup:"${clean(title)}"`
  const groups = (await mb<{ 'release-groups': { id: string; title: string }[] }>(`release-group?query=${encodeURIComponent(q)}&fmt=json&limit=5`))['release-groups']
    .sort((a, b) => Number(norm(clean(b.title)) === norm(clean(title))) - Number(norm(clean(a.title)) === norm(clean(title))))
  for (const g of groups.slice(0, 2)) {
    const { releases } = await getReleases(g.id)
    const found = releases.flatMap((r) => (r.relations ?? []).flatMap((x) => {
      const ref = parseSpotify(x.url?.resource ?? '')
      if (ref?.type !== 'album') return []
      const songs = (r.media ?? []).reduce((a, m) => a + m['track-count'], 0)
      return [{ ref, score: (songs === trackCount ? 2 : 0) + (norm(r.title) === norm(title) ? 1 : 0) }]
    })).sort((a, b) => b.score - a.score)
    const seen = new Set<string>()
    for (const { ref } of found) {
      if (seen.has(ref.id) || seen.size >= 4) continue
      seen.add(ref.id)
      const name = await spotifyTitle(ref)
      if (name !== null) return { ref, title: name }
    }
  }
  return null
}

const getReleases = (id: string) => mb<{ releases: Rel[] }>(`release?release-group=${id}&inc=url-rels+media&fmt=json&limit=100`)
