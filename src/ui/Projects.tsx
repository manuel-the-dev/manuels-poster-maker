import { useEffect, useRef, useState } from 'react'
import { download } from '../export'
import { deleteProject, fromFile, listProjects, openProject, toFile, type Project } from '../lib/db'
import { cm } from '../poster/formats'
import type { AlbumDoc } from '../poster/types'

interface Props { doc: AlbumDoc; onOpen: (d: AlbumDoc, saved: boolean) => void; onNew: () => void; onCopy: () => void; onClose: () => void }

export function Projects({ doc, onOpen, onNew, onCopy, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [list, setList] = useState<Project[] | null>(null)
  const [ask, setAsk] = useState<string | null>(null)
  const [error, setError] = useState('')
  const refresh = () => listProjects().then(setList, () => setError('Der Browser gibt den Speicher nicht frei. Im privaten Fenster lassen sich Projekte nur als Datei sichern.'))
  useEffect(() => { ref.current?.showModal(); void refresh() }, [])

  return (
    <dialog ref={ref} className="projects" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close() }}>
      <div className="inner">
        <div className="row"><h2>Projekte</h2><button className="icon" onClick={() => ref.current?.close()} aria-label="Schließen"><svg viewBox="0 0 16 16"><path d="m4 4 8 8m0-8-8 8" /></svg></button></div>
        <div className="choice">
          <button onClick={() => { onNew(); ref.current?.close() }}>Neues Poster</button>
          <button onClick={() => { onCopy(); ref.current?.close() }}>Als Kopie speichern</button>
          <button onClick={async () => download(await toFile(doc), `${(doc.mode === 'collage' ? [doc.collage.title, 'Collage'] : [doc.artist, doc.title]).filter(Boolean).join(' - ').replace(/[/\\:]/g, '_') || 'Poster'}.musikposter.json`)}>Als Datei sichern</button>
          <button onClick={() => file.current?.click()}>Datei öffnen</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try { onOpen(await fromFile(f), false); ref.current?.close() } catch (x) { setError((x as Error).message) }
          }} />
        </div>
        {error && <p className="note" role="alert">{error}</p>}
        {list?.length === 0 && <p className="hint">Noch nichts gespeichert. Klick oben links auf „Speichern“, dann erscheint das Poster hier.</p>}
        <ul className="hits">
          {list?.map((p) => (
            <li key={p.id} className="project">
              <button onClick={async () => { try { onOpen(await openProject(p), true); ref.current?.close() } catch { setError('Das Projekt konnte nicht geöffnet werden.') } }}>
                <span className="thumb">{p.thumb && <img src={p.thumb} alt="" />}</span>
                <span className="what">
                  <strong>{(p.doc.mode === 'collage' ? p.doc.collage.title : p.doc.title) || 'Ohne Titel'}</strong>
                  <span>{p.doc.mode === 'collage' ? 'Collage' : p.doc.artist}</span>
                  <span>{cm(p.doc.width)} × {cm(p.doc.height)} cm, {new Date(p.updated).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </span>
              </button>
              {ask === p.id
                ? <span className="confirm"><button onClick={async () => { await deleteProject(p.id); setAsk(null); void refresh() }}>Endgültig löschen</button><button onClick={() => setAsk(null)}>Behalten</button></span>
                : <button className="remove" onClick={() => setAsk(p.id)} aria-label={`${p.doc.title || 'Projekt'} löschen`}>Löschen</button>}
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}
