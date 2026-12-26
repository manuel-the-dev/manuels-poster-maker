import { cachedJson } from './http'
import { matchesSong, norm } from './itunes'

/**
 * Apples Suche lässt bei Songtiteln oft gerade die passenden Künstler aus („maske weg“ findet Souly nicht).
 * LRCLIB, eine offene Songtext-Datenbank, kennt sie und verrät, von wem ein Song ist.
 */
interface Entry { trackName: string; artistName: string; albumName?: string | null }
export interface Tip { artist: string; exact: boolean; count: number }

/** Titel ohne Zusätze wie „(feat. …)“ oder „- Live“ */
export const bare = (t: string) => norm(t.replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, ''))
/** Erster Name einer Zusammenarbeit */
export const lead = (a: string) => a.split(/\s*(?:,|;|\/| & | feat\.? | ft\.? | x | und )\s*/i)[0].trim()

/** Trifft die Eingabe genau diesen Titel, allein oder zusammen mit dem Künstler? */
export function isExact(q: string, track: string, artist: string): boolean {
  const n = norm(q), t = bare(track)
  return !!t && [artist, lead(artist)].map(norm).some((a) => n === t || n === `${t} ${a}` || n === `${a} ${t}`)
}

/** Künstler zur Eingabe: genaue Titel zuerst, darin die mit den meisten Einträgen, also die bekanntesten. */
export function tips(q: string, entries: Entry[]): Tip[] {
  const by = new Map<string, Tip>()
  for (const e of entries) {
    if (!e.trackName || !e.artistName || !matchesSong(q, e.trackName, e.artistName)) continue
    const artist = lead(e.artistName), key = norm(artist)
    if (!key) continue
    const t = by.get(key) ?? { artist, exact: false, count: 0 }
    t.count++
    t.exact ||= isExact(q, e.trackName, e.artistName)
    by.set(key, t)
  }
  return [...by.values()].sort((a, b) => Number(b.exact) - Number(a.exact) || b.count - a.count)
}

export async function findArtists(q: string, signal?: AbortSignal): Promise<Tip[]> {
  if (norm(q).length < 3) return []
  // Nur eine Hilfe: Antwortet der Dienst nicht zügig, geht es ohne ihn weiter.
  const quick = AbortSignal.any([AbortSignal.timeout(4000), ...(signal ? [signal] : [])])
  const ask = (by: string) => cachedJson<Entry[]>(`https://lrclib.net/api/search?${by}=${encodeURIComponent(q)}`, quick).catch(() => { signal?.throwIfAborted(); return [] as Entry[] })
  const lists = await Promise.all([ask('q'), ask('track_name')])
  return tips(q, lists.flat().filter((e) => e && typeof e === 'object'))
}
