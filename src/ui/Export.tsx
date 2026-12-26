import { useMemo, useState } from 'react'
import { makePoster, shareFile, type Kind } from '../export'
import { assets } from '../lib/assets'
import { cm, effectiveDpi, GOOD_DPI, largestSharp, sceneFor } from '../poster/formats'
import type { AlbumDoc, ImageAsset } from '../poster/types'
import type { SetDoc } from '../store'

export function Export({ doc, set, cover }: { doc: AlbumDoc; set: SetDoc; cover: ImageAsset | null }) {
  const [busy, setBusy] = useState<Kind | null>(null)
  const [part, setPart] = useState(0)
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  /** Fertige Datei, die auf einen weiteren Tipp wartet: Teilen darf nur direkt nach einer Berührung starten. */
  const [file, setFile] = useState<File | null>(null)
  const phone = matchMedia('(pointer: coarse)').matches
  const give = async (f: File) => { const r = await shareFile(f); if (r !== 'abgebrochen') setFile(null); setDone(r === 'geladen' ? `Geladen: ${f.name}` : r === 'geteilt' ? 'Fertig' : '') }
  const quality = useMemo(() => {
    const r = effectiveDpi(sceneFor(doc, cover), (id) => assets.get(id))
    return r && { ...r, dpi: Math.floor(r.dpi), best: r.dpi < GOOD_DPI ? largestSharp(doc, cover) : null }
  }, [doc, cover])
  const collage = doc.mode === 'collage'
  const blank = collage ? !doc.collage.figures.length && !doc.collage.title.trim() : !doc.title.trim() && !doc.artist.trim() && !doc.tracks.length && !cover

  const run = async (kind: Kind) => {
    setBusy(kind)
    setPart(0)
    setDone('')
    setError('')
    setFile(null)
    try { const f = await makePoster(doc, kind, setPart); if (phone) setFile(f); else await give(f) } catch (e) {
      console.error(e)
      setError(kind === 'jpg' ? 'Das Bild konnte nicht erstellt werden. Schließe andere Tabs und versuch es noch einmal.' : kind === 'png' ? 'Das PNG konnte nicht erstellt werden. Schließe andere Tabs oder nimm das PDF, es braucht weniger Speicher.' : 'Das PDF konnte nicht erstellt werden. Schließe andere Tabs und versuch es noch einmal.')
    } finally { setBusy(null) }
  }

  return (
    <footer className="export">
      {file && <button className="primary ready" onClick={() => void give(file)}>Fertig: jetzt sichern oder teilen</button>}
      {quality && quality.dpi < GOOD_DPI && (
        <p className="note long">
          {collage ? 'Ein Foto' : 'Das Cover'} druckt hier nur mit <strong>{quality.dpi} dpi</strong> ({quality.px} Pixel auf {cm(quality.widthMm)} cm). Ab {GOOD_DPI} dpi wirkt es auch von Nahem scharf{quality.best ? `, das geht bis ${quality.best}` : ''}.
        </p>
      )}
      {!collage && !cover && !blank && <p className="note">Noch kein Cover: An seiner Stelle wird eine graue Fläche gedruckt.</p>}
      {error && <p className="note" role="alert">{error}</p>}
      <div className="row">
        <label className="switch"><input type="checkbox" checked={doc.bleed} onChange={(e) => set({ bleed: e.target.checked })} />3 mm Beschnitt</label>
        {quality && <span className={quality.dpi >= GOOD_DPI ? 'hint' : 'hint low'}>{collage ? 'Gröbstes Foto' : 'Cover'}: {quality.dpi} dpi</span>}
      </div>
      <div className="three">
        <button className="primary" disabled={!!busy || blank} onClick={() => void run('pdf')}>{busy === 'pdf' ? part ? `PDF ${Math.round(part * 100)} %` : 'PDF …' : 'PDF'}</button>
        <button className="primary" disabled={!!busy || blank} onClick={() => void run('png')}>{busy === 'png' ? `PNG ${Math.round(part * 100)} %` : 'PNG'}</button>
        <button className="primary" disabled={!!busy || blank} title="Kleines JPG zum Verschicken und Posten" onClick={() => void run('jpg')}>{busy === 'jpg' ? 'Erstellt …' : phone ? 'Teilen' : 'Bild'}</button>
      </div>
      <p className="hint status" role="status">{done}</p>
    </footer>
  )
}
