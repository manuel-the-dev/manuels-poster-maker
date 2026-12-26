export type ReleaseKind = 'Album' | 'EP' | 'Single'
export interface Hit {
  key: string
  source: 'itunes' | 'musicbrainz'
  /** Bekanntheit des Songtreffers, je höher desto bekannter */
  fame?: number
  id: string
  title: string
  artist: string
  year: string
  kind: ReleaseKind
  trackCount: number | null
  thumb: string
  /** Gesuchter Song, falls das Album darüber gefunden wurde */
  song?: string
}
export interface AlbumData {
  title: string
  artist: string
  year: string
  release: string
  label: string
  tracks: { title: string; length: string }[]
  cover: Blob | null
}
