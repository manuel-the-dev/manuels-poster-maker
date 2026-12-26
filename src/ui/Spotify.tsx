import { useEffect, useRef, useState } from 'react'
import { findSpotify, parseSpotify, spotifyCode, spotifyTitle, spotifyUrl, type SpotifyRef } from '../music/spotify'
import type { AlbumDoc } from '../poster/types'
import type { SetDoc } from '../store'

export function Spotify({ doc, set }: { doc: AlbumDoc; set: SetDoc }) {
  const [state, setState] = useState<'' | 'busy' | 'none' | 'bad' | 'error'>('')
  const [text, setText] = useState('')
  const tried = useRef(new Set<string>())
  const job = useRef(0)
  const { id, spotify } = doc

  const apply = async (mine: number, ref: SpotifyRef, title: string) => {
    const path = await spotifyCode(ref)
    if (mine !== job.current) return
    set((d) => (d.id === id ? { spotify: { show: true, url: spotifyUrl(ref), title, path } } : {}), 'spotify')
    setState('')
    setText('')
  }

  const auto = async () => {
    const mine = ++job.current
    tried.current.add(id)
    setState('busy')
    try {
      const hit = await findSpotify(doc.artist, doc.title, doc.tracks.length)
      if (mine !== job.current) return
      if (hit) await apply(mine, hit.ref, hit.title)
      else setState('none')
    } catch { if (mine === job.current) setState('error') }
  }

  const manual = async (value: string) => {
    setText(value)
    const ref = parseSpotify(value)
    if (!ref) { job.current++; setState(value.trim() ? 'bad' : ''); return }
    const mine = ++job.current
    setState('busy')
    try {
      const title = await spotifyTitle(ref)
      if (mine !== job.current) return
      if (title === null) setState('bad')
      else await apply(mine, ref, title)
    } catch { if (mine === job.current) setState('error') }
  }

  // Beim Einschalten und bei einem neuen Album den Link selbst suchen, je Album nur einmal.
  useEffect(() => {
    job.current++
    setState('')
    setText('')
    if (spotify.show && !spotify.path && doc.title.trim() && doc.artist.trim() && !tried.current.has(id)) void auto()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, spotify.show])

  return (
    <section>
      <div className="row">
        <h2>Spotify-Code</h2>
        <label className="switch"><input type="checkbox" checked={spotify.show} onChange={(e) => { const show = e.target.checked; set((d) => ({ spotify: { ...d.spotify, show } }), 'spotify') }} />Auf dem Poster zeigen</label>
      </div>
      {spotify.show && (
        <>
          {spotify.path && spotify.url && <p className="hint">Führt zu <a href={spotify.url} target="_blank" rel="noreferrer">{spotify.title || 'Spotify'}</a>.</p>}
          {state === 'busy' && <p className="hint" role="status">Sucht den Code bei Spotify …</p>}
          {state === 'none' && <p className="note">Zu diesem Album ist kein Spotify-Link bekannt. Öffne es in Spotify, wähle „Teilen“, dann „Link kopieren“, und füge ihn hier ein.</p>}
          {state === 'bad' && <p className="note">Das ist kein gültiger Spotify-Link. Er sieht so aus: https://open.spotify.com/album/…</p>}
          {state === 'error' && <p className="note">Die Suche hat keine Antwort bekommen. <button className="link" onClick={() => void auto()}>Noch einmal versuchen</button> oder den Link selbst einfügen.</p>}
          <label className="field">
            <span>{spotify.path ? 'Anderen Link verwenden' : 'Link von Spotify einfügen'}</span>
            <input value={text} placeholder="https://open.spotify.com/album/…" onChange={(e) => void manual(e.target.value)} />
          </label>
        </>
      )}
    </section>
  )
}
