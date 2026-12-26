import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { search } from '../music'
import { norm } from '../music/itunes'
import type { Hit } from '../music/types'

type State = { hits: Hit[]; source: Hit['source']; q: string }

export function Search({ onPick, loading }: { onPick: (h: Hit) => Promise<boolean>; loading: string | null }) {
  const [q, setQ] = useState('')
  const [state, setState] = useState<State | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(true)
  const [singles, setSingles] = useState(false)
  const running = useRef<AbortController | null>(null)
  const term = q.trim()

  const go = useCallback(async (t: string, source: 'auto' | 'musicbrainz') => {
    running.current?.abort()
    const ctl = (running.current = new AbortController())
    setBusy(true)
    setError('')
    try {
      const r = await search(t, source, ctl.signal)
      if (ctl.signal.aborted) return
      setState({ ...r, q: t })
      // Der beste Treffer entscheidet, welche Liste zuerst erscheint.
      setSingles(r.hits[0]?.kind === 'Single')
      setOpen(true)
    } catch {
      if (!ctl.signal.aborted) setError('Die Musikdienste antworten nicht. Prüfe die Internetverbindung oder warte eine Minute und tippe dann weiter.')
    } finally {
      if (running.current === ctl) setBusy(false)
    }
  }, [])

  // Vorschläge schon beim Tippen, sobald die Eingabe kurz ruht.
  useEffect(() => {
    if (term.length < 2) {
      running.current?.abort()
      setBusy(false)
      setState(null)
      setError('')
      return
    }
    const t = setTimeout(() => void go(term, 'auto'), 350)
    return () => clearTimeout(t)
  }, [term, go])

  const list = state?.hits.filter((h) => (h.kind === 'Single') === singles) ?? []
  const count = (s: boolean) => state?.hits.filter((h) => (h.kind === 'Single') === s).length ?? 0

  return (
    <section className="search">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (term && state?.q !== term && !busy) void go(term, 'auto') }} role="search">
        <input data-own-undo type="search" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} placeholder="Künstler, Album oder Song" aria-label="Künstler, Album oder Song suchen" autoComplete="off" spellCheck={false} autoFocus />
        <span className="hint busy" role="status">{busy ? 'Sucht …' : ''}</span>
      </form>
      {error && <p className="note" role="alert">{error}</p>}
      {state && !open && (
        <button className="link" onClick={() => setOpen(true)}>Treffer für „{state.q}“ wieder anzeigen</button>
      )}
      {state && open && (
        <>
          {state.hits.length === 0 && <p className="hint">Nichts gefunden für „{state.q}“. Prüfe die Schreibweise oder ergänze den Künstler.</p>}
          {state.hits.length > 0 && (
            <div className="tabs" role="group" aria-label="Art der Treffer">
              <button aria-pressed={!singles} onClick={() => setSingles(false)}>Alben und EPs <span>{count(false)}</span></button>
              <button aria-pressed={singles} onClick={() => setSingles(true)}>Singles <span>{count(true)}</span></button>
            </div>
          )}
          <ul className="hits" aria-busy={busy}>
            {list.map((h) => (
              <li key={h.key}>
                <button onClick={async () => { if (await onPick(h)) setOpen(false) }} aria-busy={loading === h.key}>
                  <span className="thumb">{h.thumb && <img crossOrigin="anonymous" src={import.meta.env.VITE_WEB === '1' ? h.thumb : `/proxy?url=${encodeURIComponent(h.thumb)}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />}</span>
                  <span className="what">
                    <strong>{h.title}</strong>
                    <span>{h.artist}</span>
                    {h.song && norm(h.song) !== norm(h.title) && <span className="song">mit „{h.song}“</span>}
                    <span>{loading === h.key ? 'Lädt Cover und Songs …' : [h.year, h.kind === 'EP' && 'EP', h.trackCount && `${h.trackCount} ${h.trackCount === 1 ? 'Song' : 'Songs'}`].filter(Boolean).join(', ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {state.source === 'itunes'
            ? <button className="link" disabled={busy} onClick={() => void go(state.q, 'musicbrainz')}>Nicht dabei? In MusicBrainz suchen</button>
            : <p className="hint">Treffer aus MusicBrainz, Cover aus dem Cover Art Archive.</p>}
        </>
      )}
    </section>
  )
}
